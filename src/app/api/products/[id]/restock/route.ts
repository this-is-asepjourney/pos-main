import { NextResponse, type NextRequest } from "next/server";
import { v4 as uuidv4 } from "uuid";
import pool from "@/lib/db";
import { getSession } from "@/lib/auth";
import { requireManagerSession } from "@/lib/rbac";
import type { RowDataPacket } from "@/lib/db";

type Params = { params: Promise<{ id: string }> };

export async function POST(request: NextRequest, { params }: Params) {
  try {
    const session = await getSession();
    const denied = requireManagerSession(session);
    if (denied) return denied;

    const { id } = await params;
    const { qty, branchId, note } = (await request.json()) as {
      qty: number;
      branchId?: string;
      note?: string;
    };

    if (!Number.isFinite(qty) || qty <= 0) {
      return NextResponse.json(
        { error: "Jumlah restock harus lebih dari 0." },
        { status: 400 },
      );
    }

    const delta = Math.floor(qty);
    const branch = branchId ?? "main";

    const conn = await pool.getConnection();
    let newTotalStock = 0;

    try {
      await conn.beginTransaction();

      const [rows] = await conn.query<RowDataPacket[]>(
        "SELECT name, stock_by_branch, total_stock FROM products WHERE id = ? AND tenant_id = ? FOR UPDATE",
        [id, session!.tenantId],
      );

      if (!rows[0]) {
        await conn.rollback();
        return NextResponse.json(
          { error: "Produk tidak ditemukan." },
          { status: 404 },
        );
      }

      const currentStockByBranch: Record<string, number> =
        typeof rows[0].stock_by_branch === "string"
          ? JSON.parse(rows[0].stock_by_branch)
          : { ...(rows[0].stock_by_branch ?? {}) };

      const before = Number(currentStockByBranch[branch] ?? 0);
      const after = before + delta;
      currentStockByBranch[branch] = after;
      newTotalStock = Object.values(currentStockByBranch).reduce(
        (sum, val) => sum + Math.max(0, Number(val) || 0),
        0,
      );

      await conn.query(
        "UPDATE products SET stock_by_branch = ?, total_stock = ?, updated_at = NOW() WHERE id = ? AND tenant_id = ?",
        [JSON.stringify(currentStockByBranch), newTotalStock, id, session!.tenantId],
      );

      await conn.query(
        `INSERT INTO stock_movements
          (id, tenant_id, product_id, product_name, branch_id, type, qty_delta, stock_before, stock_after, note, user_id, user_name)
         VALUES (?, ?, ?, ?, ?, 'restock', ?, ?, ?, ?, ?, ?)`,
        [
          uuidv4(),
          session!.tenantId,
          id,
          rows[0].name,
          branch,
          delta,
          before,
          after,
          note?.trim() || "Restock produk",
          session!.uid,
          session!.name,
        ],
      );

      await conn.commit();
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }

    return NextResponse.json({ success: true, totalStock: newTotalStock });
  } catch (error) {
    console.error("Restock error:", error);
    return NextResponse.json(
      { error: "Gagal restock produk." },
      { status: 500 },
    );
  }
}
