import { NextResponse, type NextRequest } from "next/server";
import pool from "@/lib/db";
import { getSession } from "@/lib/auth";
import { isManagerRole } from "@/lib/rbac";
import { publishAaronEvent } from "@/lib/aaron";
import type { RowDataPacket } from "@/lib/db";

type Params = { params: Promise<{ id: string }> };

export async function POST(request: NextRequest, { params }: Params) {
  try {
    const session = await getSession();
    if (!session?.tenantId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const body = (await request.json().catch(() => ({}))) as {
      closingCash?: number;
      notes?: string;
    };

    const [shiftRows] = await pool.query<RowDataPacket[]>(
      "SELECT * FROM attendance WHERE id = ? AND tenant_id = ? LIMIT 1",
      [id, session.tenantId],
    );

    const shift = shiftRows[0];
    if (!shift) {
      return NextResponse.json({ error: "Shift tidak ditemukan." }, { status: 404 });
    }

    if (shift.user_id !== session.uid && !isManagerRole(session.role) && !session.isSuperAdmin) {
      return NextResponse.json(
        { error: "Anda tidak memiliki izin mengakhiri shift orang lain." },
        { status: 403 },
      );
    }

    if (shift.status === "closed") {
      return NextResponse.json({ error: "Shift sudah ditutup." }, { status: 400 });
    }

    // Hitung total penjualan cash oleh kasir selama shift berjalan (Z-Report)
    const [cashRows] = await pool.query<RowDataPacket[]>(
      `SELECT
         COALESCE(SUM(CASE WHEN payment_method = 'cash' THEN total_price ELSE 0 END), 0) AS cash_sales,
         COALESCE(SUM(CASE WHEN payment_method = 'qris' THEN total_price ELSE 0 END), 0) AS qris_sales,
         COALESCE(SUM(CASE WHEN payment_method = 'debit' THEN total_price ELSE 0 END), 0) AS debit_sales,
         COUNT(*) AS trx_count
       FROM transactions
       WHERE tenant_id = ?
         AND user_id = ?
         AND status = 'completed'
         AND created_at >= ?`,
      [session.tenantId, shift.user_id, shift.started_at],
    );

    const openingCash = Number(shift.opening_cash ?? 0);
    const cashSales = Number(cashRows[0]?.cash_sales ?? 0);
    const qrisSales = Number(cashRows[0]?.qris_sales ?? 0);
    const debitSales = Number(cashRows[0]?.debit_sales ?? 0);
    const trxCount = Number(cashRows[0]?.trx_count ?? 0);

    const expectedCash = openingCash + cashSales;
    const closingCash =
      body.closingCash !== undefined && body.closingCash !== null && body.closingCash !== ("" as unknown as number)
        ? Math.max(0, Number(body.closingCash) || 0)
        : expectedCash;
    const cashDifference = closingCash - expectedCash;
    const notes = body.notes?.trim() || null;

    await pool.query(
      `UPDATE attendance
       SET status = 'closed',
           ended_at = NOW(),
           closing_cash = ?,
           expected_cash = ?,
           cash_difference = ?,
           notes = ?
       WHERE id = ? AND tenant_id = ?`,
      [closingCash, expectedCash, cashDifference, notes, id, session.tenantId],
    );

    const { logActivity } = await import("@/lib/activity");
    await logActivity({
      tenantId: session.tenantId,
      userId: session.uid,
      userName: session.name,
      action: "SHIFT_END",
      description: `Menutup shift (${trxCount} trx). Ekspektasi kas: Rp${expectedCash.toLocaleString("id-ID")}, Fisik: Rp${closingCash.toLocaleString("id-ID")}, Selisih: Rp${cashDifference.toLocaleString("id-ID")}`,
      metadata: {
        shiftId: id,
        openingCash,
        cashSales,
        qrisSales,
        debitSales,
        expectedCash,
        closingCash,
        cashDifference,
        trxCount,
        notes,
      },
    });

    void publishAaronEvent("shift_closed", session.tenantId, {
      cashier: shift.user_name,
      trx_count: trxCount,
      opening_cash: openingCash,
      cash_sales: cashSales,
      qris_sales: qrisSales,
      debit_sales: debitSales,
      expected_cash: expectedCash,
      closing_cash: closingCash,
      cash_difference: cashDifference,
    });

    return NextResponse.json({
      success: true,
      summary: {
        openingCash,
        cashSales,
        qrisSales,
        debitSales,
        trxCount,
        expectedCash,
        closingCash,
        cashDifference,
      },
    });
  } catch (error) {
    console.error("End shift error:", error);
    return NextResponse.json(
      { error: "Gagal mengakhiri shift." },
      { status: 500 },
    );
  }
}
