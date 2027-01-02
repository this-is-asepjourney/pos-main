import { NextResponse, type NextRequest } from "next/server";
import { v4 as uuidv4 } from "uuid";
import pool from "@/lib/db";
import { getSession } from "@/lib/auth";
import { requireManagerSession } from "@/lib/rbac";
import type { RowDataPacket } from "@/lib/db";

type Params = { params: Promise<{ id: string }> };

export async function PUT(request: NextRequest, { params }: Params) {
  try {
    const session = await getSession();
    const denied = requireManagerSession(session);
    if (denied) return denied;

    const { id } = await params;
    const body = (await request.json()) as {
      name: string;
      price: number;
      costPrice?: number;
      stock: number;
      categoryId: string;
      categoryName: string;
      imageUrl?: string;
      sku?: string;
      barcode?: string;
      branchId?: string;
    };

    if (!body.name?.trim()) {
      return NextResponse.json({ error: "Nama produk wajib diisi." }, { status: 400 });
    }

    // Ambil stok eksisting agar stok cabang lain TIDAK terhapus saat edit produk
    const [existingRows] = await pool.query<RowDataPacket[]>(
      "SELECT stock_by_branch, total_stock FROM products WHERE id = ? AND tenant_id = ? LIMIT 1",
      [id, session!.tenantId],
    );

    if (!existingRows[0]) {
      return NextResponse.json({ error: "Produk tidak ditemukan." }, { status: 404 });
    }

    const branchId = body.branchId ?? "main";
    const newBranchStock = Math.max(0, Math.floor(Number(body.stock) || 0));
    const stockByBranch: Record<string, number> =
      typeof existingRows[0].stock_by_branch === "string"
        ? JSON.parse(existingRows[0].stock_by_branch)
        : { ...(existingRows[0].stock_by_branch ?? {}) };

    const oldBranchStock = Number(stockByBranch[branchId] ?? 0);
    stockByBranch[branchId] = newBranchStock;
    const newTotalStock = Object.values(stockByBranch).reduce(
      (sum, val) => sum + Math.max(0, Number(val) || 0),
      0,
    );

    const price = Math.max(0, Number(body.price) || 0);
    const costPrice = Math.max(0, Number(body.costPrice) || 0);

    await pool.query(
      `UPDATE products
       SET name = ?, name_lower = ?, price = ?, cost_price = ?, category_id = ?,
           category_name = ?, image_url = ?, sku = ?, barcode = ?, is_active = TRUE,
           stock_by_branch = ?, total_stock = ?, updated_at = NOW()
       WHERE id = ? AND tenant_id = ?`,
      [
        body.name.trim(),
        body.name.trim().toLowerCase(),
        price,
        costPrice,
        body.categoryId || null,
        body.categoryName || "",
        body.imageUrl ?? "",
        body.sku?.trim() ?? "",
        body.barcode?.trim() ?? "",
        JSON.stringify(stockByBranch),
        newTotalStock,
        id,
        session!.tenantId,
      ],
    );

    const delta = newBranchStock - oldBranchStock;
    if (delta !== 0) {
      await pool.query(
        `INSERT INTO stock_movements
          (id, tenant_id, product_id, product_name, branch_id, type, qty_delta, stock_before, stock_after, note, user_id, user_name)
         VALUES (?, ?, ?, ?, ?, 'adjustment', ?, ?, ?, 'Penyesuaian stok via edit produk', ?, ?)`,
        [
          uuidv4(),
          session!.tenantId,
          id,
          body.name.trim(),
          branchId,
          delta,
          oldBranchStock,
          newBranchStock,
          session!.uid,
          session!.name,
        ],
      );
    }

    return NextResponse.json({ success: true, totalStock: newTotalStock });
  } catch (error) {
    console.error("Update product error:", error);
    return NextResponse.json(
      { error: "Gagal mengubah produk." },
      { status: 500 },
    );
  }
}

export async function DELETE(_request: NextRequest, { params }: Params) {
  try {
    const session = await getSession();
    const denied = requireManagerSession(session);
    if (denied) return denied;

    const { id } = await params;

    await pool.query(
      "DELETE FROM products WHERE id = ? AND tenant_id = ?",
      [id, session!.tenantId],
    );

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Delete product error:", error);
    return NextResponse.json(
      { error: "Gagal menghapus produk." },
      { status: 500 },
    );
  }
}
