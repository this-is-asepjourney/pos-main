import { NextResponse, type NextRequest } from "next/server";
import { v4 as uuidv4 } from "uuid";
import pool from "@/lib/db";
import { getSession } from "@/lib/auth";
import { requireManagerSession } from "@/lib/rbac";
import { publishAaronEvent } from "@/lib/aaron";
import type { RowDataPacket } from "@/lib/db";

type Params = { params: Promise<{ id: string }> };

export async function GET(_request: NextRequest, { params }: Params) {
  try {
    const session = await getSession();
    if (!session?.tenantId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const [rows] = await pool.query<RowDataPacket[]>(
      "SELECT * FROM transactions WHERE id = ? AND tenant_id = ? LIMIT 1",
      [id, session.tenantId],
    );

    const r = rows[0];
    if (!r) {
      return NextResponse.json({ error: "Transaksi tidak ditemukan." }, { status: 404 });
    }

    const [items] = await pool.query<RowDataPacket[]>(
      "SELECT * FROM transaction_items WHERE transaction_id = ?",
      [id],
    );

    return NextResponse.json({
      id: r.id,
      invoiceCode: r.invoice_code,
      branchId: r.branch_id,
      userId: r.user_id,
      userName: r.user_name,
      subtotal: Number(r.subtotal ?? r.total_price),
      taxAmount: Number(r.tax_amount ?? 0),
      discountAmount: Number(r.discount_amount ?? 0),
      totalPrice: Number(r.total_price),
      paidAmount: Number(r.paid_amount),
      changeAmount: Number(r.change_amount),
      paymentMethod: r.payment_method,
      status: r.status,
      customerId: r.customer_id ?? null,
      customerName: r.customer_name ?? null,
      voidReason: r.void_reason ?? null,
      voidedAt: r.voided_at ?? null,
      dateKey: r.date_key,
      monthKey: r.month_key,
      createdAt: r.created_at,
      items: items.map((item) => ({
        productId: item.product_id,
        name: item.name,
        price: Number(item.price),
        costPrice: Number(item.cost_price ?? 0),
        qty: item.qty,
        subtotal: Number(item.subtotal),
        notes: item.notes ?? undefined,
      })),
    });
  } catch (error) {
    console.error("Get transaction detail error:", error);
    return NextResponse.json({ error: "Gagal memuat detail transaksi." }, { status: 500 });
  }
}

export async function PUT(request: NextRequest, { params }: Params) {
  try {
    const session = await getSession();
    const denied = requireManagerSession(session);
    if (denied) return denied;

    const { id } = await params;
    const { paidAmount, paymentMethod } = (await request.json()) as {
      paidAmount: number;
      paymentMethod: string;
    };

    const [rows] = await pool.query<RowDataPacket[]>(
      "SELECT total_price, status FROM transactions WHERE id = ? AND tenant_id = ?",
      [id, session!.tenantId],
    );

    if (!rows[0]) {
      return NextResponse.json(
        { error: "Transaksi tidak ditemukan." },
        { status: 404 },
      );
    }

    if (rows[0].status !== "completed") {
      return NextResponse.json(
        { error: "Transaksi yang sudah void/refund tidak bisa diubah." },
        { status: 400 },
      );
    }

    const totalPrice = Number(rows[0].total_price);
    if (paidAmount < 0 || paidAmount < totalPrice) {
      return NextResponse.json(
        { error: "Nominal dibayar kurang dari total transaksi." },
        { status: 400 },
      );
    }

    await pool.query(
      `UPDATE transactions SET paid_amount = ?, change_amount = ?, payment_method = ?, updated_at = NOW()
       WHERE id = ? AND tenant_id = ?`,
      [paidAmount, paidAmount - totalPrice, paymentMethod, id, session!.tenantId],
    );

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Update transaction error:", error);
    return NextResponse.json(
      { error: "Gagal mengubah transaksi." },
      { status: 500 },
    );
  }
}

/**
 * PATCH /api/transactions/[id] — Void atau Refund transaksi + pengembalian stok otomatis
 */
export async function PATCH(request: NextRequest, { params }: Params) {
  try {
    const session = await getSession();
    const denied = requireManagerSession(session);
    if (denied) return denied;

    const { id } = await params;
    const body = (await request.json()) as {
      status: "voided" | "refunded";
      reason?: string;
    };

    if (body.status !== "voided" && body.status !== "refunded") {
      return NextResponse.json(
        { error: "Status harus 'voided' atau 'refunded'." },
        { status: 400 },
      );
    }

    const reason = body.reason?.trim() || "";
    if (!reason) {
      return NextResponse.json(
        { error: "Alasan void/refund wajib diisi." },
        { status: 400 },
      );
    }

    const conn = await pool.getConnection();
    let invoiceCode = "";
    let totalPrice = 0;

    try {
      await conn.beginTransaction();

      const [trxRows] = await conn.query<RowDataPacket[]>(
        "SELECT * FROM transactions WHERE id = ? AND tenant_id = ? FOR UPDATE",
        [id, session!.tenantId],
      );

      const trx = trxRows[0];
      if (!trx) {
        await conn.rollback();
        return NextResponse.json({ error: "Transaksi tidak ditemukan." }, { status: 404 });
      }

      if (trx.status !== "completed") {
        await conn.rollback();
        return NextResponse.json(
          { error: `Transaksi sudah berstatus '${trx.status}'.` },
          { status: 400 },
        );
      }

      invoiceCode = trx.invoice_code;
      totalPrice = Number(trx.total_price);
      const branchId = trx.branch_id || "main";

      // Ambil item transaksi untuk memulihkan stok
      const [itemRows] = await conn.query<RowDataPacket[]>(
        "SELECT product_id, name, qty FROM transaction_items WHERE transaction_id = ?",
        [id],
      );

      for (const item of itemRows) {
        if (!item.product_id) continue;
        const [prodRows] = await conn.query<RowDataPacket[]>(
          "SELECT stock_by_branch, total_stock FROM products WHERE id = ? AND tenant_id = ? FOR UPDATE",
          [item.product_id, session!.tenantId],
        );
        if (!prodRows[0]) continue;

        const stockByBranch: Record<string, number> =
          typeof prodRows[0].stock_by_branch === "string"
            ? JSON.parse(prodRows[0].stock_by_branch)
            : { ...(prodRows[0].stock_by_branch ?? {}) };

        const before = Number(stockByBranch[branchId] ?? 0);
        const after = before + Number(item.qty);
        stockByBranch[branchId] = after;
        const newTotal = Object.values(stockByBranch).reduce(
          (sum, val) => sum + Math.max(0, Number(val) || 0),
          0,
        );

        await conn.query(
          "UPDATE products SET stock_by_branch = ?, total_stock = ?, updated_at = NOW() WHERE id = ? AND tenant_id = ?",
          [JSON.stringify(stockByBranch), newTotal, item.product_id, session!.tenantId],
        );

        await conn.query(
          `INSERT INTO stock_movements
            (id, tenant_id, product_id, product_name, branch_id, type, qty_delta, stock_before, stock_after, reference_id, note, user_id, user_name)
           VALUES (?, ?, ?, ?, ?, 'void_return', ?, ?, ?, ?, ?, ?, ?)`,
          [
            uuidv4(),
            session!.tenantId,
            item.product_id,
            item.name,
            branchId,
            Number(item.qty),
            before,
            after,
            invoiceCode,
            `${body.status.toUpperCase()}: ${reason}`,
            session!.uid,
            session!.name,
          ],
        );
      }

      // Kurangi poin/total_spent member bila sebelumnya terkait pelanggan
      if (trx.customer_id) {
        const deductedPoints = Math.floor(totalPrice / 10000);
        await conn.query(
          `UPDATE customers
           SET points = GREATEST(0, points - ?),
               total_spent = GREATEST(0, total_spent - ?),
               visit_count = GREATEST(0, visit_count - 1),
               updated_at = NOW()
           WHERE id = ? AND tenant_id = ?`,
          [deductedPoints, totalPrice, trx.customer_id, session!.tenantId],
        );
      }

      await conn.query(
        `UPDATE transactions
         SET status = ?, void_reason = ?, voided_by = ?, voided_at = NOW(), updated_at = NOW()
         WHERE id = ? AND tenant_id = ?`,
        [body.status, reason, session!.uid, id, session!.tenantId],
      );

      await conn.commit();
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }

    const { logActivity } = await import("@/lib/activity");
    await logActivity({
      tenantId: session!.tenantId!,
      userId: session!.uid,
      userName: session!.name,
      action: body.status === "voided" ? "VOID_TRANSACTION" : "REFUND_TRANSACTION",
      description: `${body.status.toUpperCase()} transaksi ${invoiceCode} (Rp${totalPrice.toLocaleString("id-ID")}) — Alasan: ${reason}`,
      metadata: { transactionId: id, invoiceCode, totalPrice, reason },
    });

    void publishAaronEvent(`transaction_${body.status}`, session!.tenantId!, {
      invoice_code: invoiceCode,
      total_price: totalPrice,
      actor: session!.name,
      reason,
    });

    return NextResponse.json({ success: true, status: body.status });
  } catch (error) {
    console.error("Void/Refund error:", error);
    return NextResponse.json(
      { error: "Gagal memproses void/refund transaksi." },
      { status: 500 },
    );
  }
}
