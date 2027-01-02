import { NextResponse } from "next/server";
import { v4 as uuidv4 } from "uuid";
import pool from "@/lib/db";
import { getSession } from "@/lib/auth";
import { getJakartaDateKey, getJakartaMonthKey } from "@/lib/timezone";
import { publishAaronEvent } from "@/lib/aaron";
import type { RowDataPacket } from "@/lib/db";

const VALID_PAYMENT_METHODS = new Set(["cash", "qris", "debit"]);

export async function GET(request: Request) {
  try {
    const session = await getSession();
    if (!session?.tenantId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const maxItems = Math.min(200, Math.max(1, Number(searchParams.get("limit") || 50)));
    const offset = Math.max(0, Number(searchParams.get("offset") || 0));
    const branchId = searchParams.get("branchId");
    const cashierId = searchParams.get("cashierId");
    const q = searchParams.get("q")?.trim();
    const fromDate = searchParams.get("from")?.trim();
    const toDate = searchParams.get("to")?.trim();
    const paymentMethod = searchParams.get("paymentMethod")?.trim();
    const status = searchParams.get("status")?.trim();

    let sql = `SELECT * FROM transactions WHERE tenant_id = ?`;
    const params: unknown[] = [session.tenantId];

    if (branchId && branchId !== "*") {
      sql += " AND branch_id = ?";
      params.push(branchId);
    }
    if (cashierId) {
      sql += " AND user_id = ?";
      params.push(cashierId);
    }
    if (q) {
      sql += " AND (LOWER(invoice_code) LIKE ? OR LOWER(user_name) LIKE ? OR LOWER(COALESCE(customer_name, '')) LIKE ?)";
      const like = `%${q.toLowerCase()}%`;
      params.push(like, like, like);
    }
    if (fromDate) {
      sql += " AND date_key >= ?";
      params.push(fromDate);
    }
    if (toDate) {
      sql += " AND date_key <= ?";
      params.push(toDate);
    }
    if (paymentMethod && paymentMethod !== "all") {
      sql += " AND payment_method = ?";
      params.push(paymentMethod);
    }
    if (status && status !== "all") {
      sql += " AND status = ?";
      params.push(status);
    }

    sql += " ORDER BY created_at DESC LIMIT ? OFFSET ?";
    params.push(maxItems, offset);

    const [rows] = await pool.query<RowDataPacket[]>(sql, params);

    const transactionIds = rows.map((r) => r.id);
    let itemsMap: Record<string, RowDataPacket[]> = {};

    if (transactionIds.length > 0) {
      const [itemRows] = await pool.query<RowDataPacket[]>(
        `SELECT * FROM transaction_items WHERE transaction_id IN (${transactionIds.map(() => "?").join(",")})`,
        transactionIds,
      );

      itemsMap = {};
      for (const item of itemRows) {
        if (!itemsMap[item.transaction_id]) {
          itemsMap[item.transaction_id] = [];
        }
        itemsMap[item.transaction_id].push(item);
      }
    }

    const transactions = rows.map((r) => ({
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
      paymentDetails:
        typeof r.payment_details === "string"
          ? JSON.parse(r.payment_details)
          : r.payment_details ?? null,
      status: r.status,
      customerId: r.customer_id ?? null,
      customerName: r.customer_name ?? null,
      voidReason: r.void_reason ?? null,
      voidedAt: r.voided_at ?? null,
      items: (itemsMap[r.id] ?? []).map((item) => ({
        productId: item.product_id,
        name: item.name,
        price: Number(item.price),
        costPrice: Number(item.cost_price ?? 0),
        qty: item.qty,
        subtotal: Number(item.subtotal),
        notes: item.notes ?? undefined,
      })),
      dateKey: r.date_key,
      monthKey: r.month_key,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    }));

    return NextResponse.json(transactions);
  } catch (error) {
    console.error("Get transactions error:", error);
    return NextResponse.json(
      { error: "Gagal memuat transaksi." },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  try {
    const session = await getSession();
    if (!session?.tenantId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = (await request.json()) as {
      cart: Array<{
        productId: string;
        qty: number;
        notes?: string;
      }>;
      paidAmount: number;
      paymentMethod: string;
      paymentDetails?: Record<string, number>;
      branchId?: string;
      voucherCode?: string;
      manualDiscount?: any;
      customerId?: string;
      idempotencyKey?: string;
    };

    if (!Array.isArray(body.cart) || body.cart.length === 0) {
      return NextResponse.json(
        { error: "Keranjang masih kosong." },
        { status: 400 },
      );
    }

    const paymentMethod = VALID_PAYMENT_METHODS.has(body.paymentMethod)
      ? body.paymentMethod
      : "cash";

    // Validasi qty setiap item di keranjang
    for (const item of body.cart) {
      if (!item.productId || !Number.isInteger(item.qty) || item.qty <= 0) {
        return NextResponse.json(
          { error: "Jumlah item tidak valid (harus bilangan bulat positif)." },
          { status: 400 },
        );
      }
    }

    // Idempotency guard untuk mencegah transaksi ganda (double click / offline retry)
    const idempotencyKey = body.idempotencyKey?.trim() || null;
    if (idempotencyKey) {
      const [existing] = await pool.query<RowDataPacket[]>(
        "SELECT id, invoice_code, total_price, paid_amount, change_amount, payment_method, created_at FROM transactions WHERE tenant_id = ? AND idempotency_key = ? LIMIT 1",
        [session.tenantId, idempotencyKey],
      );
      if (existing[0]) {
        return NextResponse.json(
          { invoiceCode: existing[0].invoice_code, deduplicated: true },
          { status: 200 },
        );
      }
    }

    const { discountService } = await import("@/lib/services/discount-service");
    const { calculateOrder } = await import("@/lib/pricing-engine");

    const [tenantRows] = await pool.query<RowDataPacket[]>(
      "SELECT tax_rate, tax_inclusive FROM tenants WHERE id = ?",
      [session.tenantId],
    );
    const taxRate = tenantRows[0]?.tax_rate ? Number(tenantRows[0].tax_rate) : 0;
    const taxInclusive = Boolean(tenantRows[0]?.tax_inclusive);

    const [rules, voucher] = await Promise.all([
      discountService.getActiveRules(session.tenantId),
      body.voucherCode ? discountService.getVoucher(session.tenantId, body.voucherCode) : null,
    ]);

    const transactionId = uuidv4();
    const now = new Date();
    const dateKey = getJakartaDateKey(now);
    const monthKey = getJakartaMonthKey(now);
    const datePart = dateKey.replaceAll("-", "");
    const invoiceCode = `INV-${datePart}-${now.getTime().toString().slice(-6)}`;
    const branchId = body.branchId || "main";

    // Identitas kasir selalu diambil dari session terverifikasi
    const cashierUid = session.uid;
    const cashierName = session.name;

    let customerId: string | null = null;
    let customerName: string | null = null;

    const verifiedCart: Array<{
      productId: string;
      name: string;
      price: number;
      costPrice: number;
      qty: number;
      subtotal: number;
      categoryId?: string;
      notes?: string;
      stockBefore: number;
      stockAfter: number;
      newTotalStock: number;
      stockByBranch: Record<string, number>;
    }> = [];

    let pricingResult: ReturnType<typeof calculateOrder>;
    let paidAmount = Number(body.paidAmount) || 0;
    let changeAmount = 0;

    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();

      // Lookup customer bila dipilih
      if (body.customerId) {
        const [custRows] = await conn.query<RowDataPacket[]>(
          "SELECT id, name FROM customers WHERE id = ? AND tenant_id = ? LIMIT 1",
          [body.customerId, session.tenantId],
        );
        if (custRows[0]) {
          customerId = custRows[0].id;
          customerName = custRows[0].name;
        }
      }

      // Lock dan ambil harga resmi + stok dari DB (anti manipulasi harga client)
      for (const item of body.cart) {
        const [productRows] = await conn.query<RowDataPacket[]>(
          "SELECT id, name, price, cost_price, category_id, stock_by_branch, total_stock FROM products WHERE id = ? AND tenant_id = ? FOR UPDATE",
          [item.productId, session.tenantId],
        );

        const prod = productRows[0];
        if (!prod) {
          throw new Error(`Produk tidak ditemukan (${item.productId}).`);
        }

        const stockByBranch: Record<string, number> =
          typeof prod.stock_by_branch === "string"
            ? JSON.parse(prod.stock_by_branch)
            : { ...(prod.stock_by_branch ?? {}) };

        const branchStock = Number(stockByBranch[branchId] ?? prod.total_stock ?? 0);
        if (branchStock < item.qty) {
          throw new Error(`Stok ${prod.name} tersisa ${branchStock}.`);
        }

        const stockAfter = branchStock - item.qty;
        stockByBranch[branchId] = stockAfter;
        const newTotalStock = Object.values(stockByBranch).reduce(
          (sum, val) => sum + Math.max(0, Number(val) || 0),
          0,
        );

        const officialPrice = Number(prod.price);
        const officialCost = Number(prod.cost_price ?? 0);

        verifiedCart.push({
          productId: prod.id,
          name: prod.name,
          price: officialPrice,
          costPrice: officialCost,
          qty: item.qty,
          subtotal: officialPrice * item.qty,
          categoryId: prod.category_id ?? undefined,
          notes: item.notes?.trim() || undefined,
          stockBefore: branchStock,
          stockAfter,
          newTotalStock,
          stockByBranch,
        });
      }

      // Hitung diskon & pajak memakai harga resmi dari database
      pricingResult = calculateOrder(
        {
          tenantId: session.tenantId,
          cart: verifiedCart,
          voucherCode: body.voucherCode,
          manualDiscount: body.manualDiscount,
          taxRate,
          taxInclusive,
        },
        rules,
        voucher,
      );

      if (pricingResult.errors && pricingResult.errors.length > 0) {
        await conn.rollback();
        return NextResponse.json(
          { error: pricingResult.errors.join(", ") },
          { status: 400 },
        );
      }

      if (paymentMethod === "qris") {
        paidAmount = pricingResult.total;
        changeAmount = 0;
      } else {
        if (paidAmount < pricingResult.total) {
          await conn.rollback();
          return NextResponse.json(
            { error: "Nominal bayar kurang dari total belanja." },
            { status: 400 },
          );
        }
        changeAmount = paidAmount - pricingResult.total;
      }

      // Update stok produk & catat kartu stok (stock_movements)
      for (const item of verifiedCart) {
        await conn.query(
          "UPDATE products SET stock_by_branch = ?, total_stock = ?, updated_at = NOW() WHERE id = ? AND tenant_id = ?",
          [JSON.stringify(item.stockByBranch), item.newTotalStock, item.productId, session.tenantId],
        );

        await conn.query(
          `INSERT INTO stock_movements
            (id, tenant_id, product_id, product_name, branch_id, type, qty_delta, stock_before, stock_after, reference_id, note, user_id, user_name)
           VALUES (?, ?, ?, ?, ?, 'sale', ?, ?, ?, ?, ?, ?, ?)`,
          [
            uuidv4(),
            session.tenantId,
            item.productId,
            item.name,
            branchId,
            -item.qty,
            item.stockBefore,
            item.stockAfter,
            invoiceCode,
            `Penjualan ${invoiceCode}`,
            cashierUid,
            cashierName,
          ],
        );
      }

      // Simpan transaksi utama
      await conn.query(
        `INSERT INTO transactions (
           id, tenant_id, invoice_code, branch_id, user_id, user_name,
           total_price, paid_amount, change_amount, payment_method, payment_details, status,
           date_key, month_key, subtotal, tax_amount, discount_amount, discount_snapshot,
           customer_id, customer_name, idempotency_key
         )
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'completed', ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          transactionId,
          session.tenantId,
          invoiceCode,
          branchId,
          cashierUid,
          cashierName,
          pricingResult.total,
          paidAmount,
          changeAmount,
          paymentMethod,
          body.paymentDetails ? JSON.stringify(body.paymentDetails) : null,
          dateKey,
          monthKey,
          pricingResult.subtotal,
          pricingResult.taxAmount,
          pricingResult.discountAmount,
          JSON.stringify(pricingResult.appliedDiscounts),
          customerId,
          customerName,
          idempotencyKey,
        ],
      );

      // Simpan item transaksi (dengan HPP snapshot & catatan)
      for (const item of verifiedCart) {
        await conn.query(
          `INSERT INTO transaction_items (transaction_id, product_id, name, price, cost_price, qty, subtotal, notes)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            transactionId,
            item.productId,
            item.name,
            item.price,
            item.costPrice,
            item.qty,
            item.subtotal,
            item.notes ?? null,
          ],
        );
      }

      await discountService.saveTransactionDiscounts(
        transactionId,
        session.tenantId,
        pricingResult.appliedDiscounts,
        conn,
      );

      const appliedVoucher = pricingResult.appliedDiscounts.find((ad) => ad.type === "VOUCHER");
      if (appliedVoucher && appliedVoucher.id) {
        await discountService.markVoucherUsed(session.tenantId, appliedVoucher.id, conn);
      }

      // Update loyalty points & statistik pelanggan jika member dipilih (1 poin / Rp10.000)
      if (customerId) {
        const earnedPoints = Math.floor(pricingResult.total / 10000);
        await conn.query(
          `UPDATE customers
           SET points = points + ?, total_spent = total_spent + ?, visit_count = visit_count + 1, updated_at = NOW()
           WHERE id = ? AND tenant_id = ?`,
          [earnedPoints, pricingResult.total, customerId, session.tenantId],
        );
      }

      await conn.commit();
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }

    const { logActivity } = await import("@/lib/activity");
    await logActivity({
      tenantId: session.tenantId,
      userId: cashierUid,
      userName: cashierName,
      action: "CREATE_TRANSACTION",
      description: `Membuat transaksi ${invoiceCode} senilai Rp${pricingResult.total.toLocaleString("id-ID")}`,
      metadata: {
        invoiceCode,
        total: pricingResult.total,
        subtotal: pricingResult.subtotal,
        discount: pricingResult.discountAmount,
        tax: pricingResult.taxAmount,
        items: verifiedCart.length,
        customerName,
      },
    });

    // Notifikasi non-blocking ke Aaron Core bila ada produk menipis (<= 10)
    const lowStockTriggered = verifiedCart.filter((i) => i.newTotalStock <= 10);
    if (lowStockTriggered.length > 0) {
      void publishAaronEvent("low_stock", session.tenantId, {
        invoice_code: invoiceCode,
        items: lowStockTriggered.map((i) => ({ name: i.name, remaining: i.newTotalStock })),
      });
    }

    const receiptTransaction = {
      id: transactionId,
      invoiceCode,
      branchId,
      userId: cashierUid,
      userName: cashierName,
      subtotal: pricingResult.subtotal,
      taxAmount: pricingResult.taxAmount,
      discountAmount: pricingResult.discountAmount,
      totalPrice: pricingResult.total,
      paidAmount,
      changeAmount,
      paymentMethod,
      status: "completed" as const,
      customerId,
      customerName,
      dateKey,
      monthKey,
      createdAt: now.toISOString(),
      items: verifiedCart.map((i) => ({
        productId: i.productId,
        name: i.name,
        price: i.price,
        costPrice: i.costPrice,
        qty: i.qty,
        subtotal: i.subtotal,
        notes: i.notes,
      })),
    };

    return NextResponse.json({ invoiceCode, transaction: receiptTransaction }, { status: 201 });
  } catch (error) {
    console.error("Checkout error:", error);
    const message = error instanceof Error ? error.message : "Checkout gagal diproses.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
