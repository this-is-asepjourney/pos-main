import { NextResponse } from "next/server";
import pool from "@/lib/db";
import { getSession } from "@/lib/auth";
import type { RowDataPacket } from "@/lib/db";

export async function GET(request: Request) {
  try {
    const session = await getSession();
    if (!session?.tenantId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const productId = searchParams.get("productId")?.trim();
    const type = searchParams.get("type")?.trim();
    const limit = Math.min(200, Math.max(1, Number(searchParams.get("limit") || 100)));

    let sql = "SELECT * FROM stock_movements WHERE tenant_id = ?";
    const params: unknown[] = [session.tenantId];

    if (productId) {
      sql += " AND product_id = ?";
      params.push(productId);
    }
    if (type && type !== "all") {
      sql += " AND type = ?";
      params.push(type);
    }

    sql += " ORDER BY created_at DESC LIMIT ?";
    params.push(limit);

    const [rows] = await pool.query<RowDataPacket[]>(sql, params);

    const movements = rows.map((r) => ({
      id: r.id,
      productId: r.product_id,
      productName: r.product_name,
      branchId: r.branch_id,
      type: r.type,
      qtyDelta: Number(r.qty_delta),
      stockBefore: Number(r.stock_before),
      stockAfter: Number(r.stock_after),
      referenceId: r.reference_id ?? null,
      note: r.note ?? null,
      userId: r.user_id ?? null,
      userName: r.user_name ?? null,
      createdAt: r.created_at,
    }));

    return NextResponse.json(movements);
  } catch (error) {
    console.error("Get stock movements error:", error);
    return NextResponse.json({ error: "Gagal memuat kartu stok." }, { status: 500 });
  }
}
