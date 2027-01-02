import { NextResponse } from "next/server";
import { v4 as uuidv4 } from "uuid";
import pool from "@/lib/db";
import { getSession } from "@/lib/auth";
import { requireManagerSession } from "@/lib/rbac";
import type { RowDataPacket } from "@/lib/db";

export async function GET() {
  try {
    const session = await getSession();
    if (!session?.tenantId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT id, name, name_lower, price, cost_price, category_id, category_name,
              image_url, sku, barcode, is_active, stock_by_branch, total_stock,
              created_at, updated_at
       FROM products
       WHERE tenant_id = ?
       ORDER BY name ASC`,
      [session.tenantId],
    );

    const products = rows.map((r) => ({
      id: r.id,
      name: r.name,
      nameLower: r.name_lower,
      price: Number(r.price),
      costPrice: Number(r.cost_price ?? 0),
      stock: r.total_stock ?? 0,
      categoryId: r.category_id ?? "",
      categoryName: r.category_name ?? "",
      imageUrl: r.image_url || undefined,
      sku: r.sku || undefined,
      barcode: r.barcode || undefined,
      isActive: Boolean(r.is_active),
      stockByBranch:
        typeof r.stock_by_branch === "string"
          ? JSON.parse(r.stock_by_branch)
          : r.stock_by_branch ?? {},
      totalStock: r.total_stock ?? 0,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    }));

    return NextResponse.json(products);
  } catch (error) {
    console.error("Get products error:", error);
    return NextResponse.json(
      { error: "Gagal memuat produk." },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  try {
    const session = await getSession();
    const denied = requireManagerSession(session);
    if (denied) return denied;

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

    const id = uuidv4();
    const branchId = body.branchId ?? "main";
    const stock = Math.max(0, Math.floor(Number(body.stock) || 0));
    const price = Math.max(0, Number(body.price) || 0);
    const costPrice = Math.max(0, Number(body.costPrice) || 0);
    const stockByBranch = { [branchId]: stock };

    await pool.query(
      `INSERT INTO products (id, tenant_id, name, name_lower, price, cost_price, category_id, category_name,
                             image_url, sku, barcode, is_active, stock_by_branch, total_stock)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, TRUE, ?, ?)`,
      [
        id,
        session!.tenantId,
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
        stock,
      ],
    );

    if (stock > 0) {
      await pool.query(
        `INSERT INTO stock_movements
          (id, tenant_id, product_id, product_name, branch_id, type, qty_delta, stock_before, stock_after, note, user_id, user_name)
         VALUES (?, ?, ?, ?, ?, 'initial', ?, 0, ?, 'Stok awal produk baru', ?, ?)`,
        [
          uuidv4(),
          session!.tenantId,
          id,
          body.name.trim(),
          branchId,
          stock,
          stock,
          session!.uid,
          session!.name,
        ],
      );
    }

    const { logActivity } = await import("@/lib/activity");
    await logActivity({
      tenantId: session!.tenantId!,
      userId: session!.uid,
      userName: session!.name,
      action: "ADD_PRODUCT",
      description: `Menambahkan produk baru: ${body.name.trim()} (Harga Rp${price.toLocaleString("id-ID")}, HPP Rp${costPrice.toLocaleString("id-ID")})`,
    });

    return NextResponse.json({ id }, { status: 201 });
  } catch (error) {
    console.error("Create product error:", error);
    return NextResponse.json(
      { error: "Gagal menyimpan produk." },
      { status: 500 },
    );
  }
}
