import { NextResponse } from "next/server";
import { v4 as uuidv4 } from "uuid";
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
    const q = searchParams.get("q")?.trim();

    let sql = "SELECT * FROM customers WHERE tenant_id = ?";
    const params: unknown[] = [session.tenantId];

    if (q) {
      sql += " AND (LOWER(name) LIKE ? OR LOWER(COALESCE(phone, '')) LIKE ? OR LOWER(COALESCE(email, '')) LIKE ?)";
      const like = `%${q.toLowerCase()}%`;
      params.push(like, like, like);
    }

    sql += " ORDER BY total_spent DESC, name ASC LIMIT 200";

    const [rows] = await pool.query<RowDataPacket[]>(sql, params);

    const customers = rows.map((r) => ({
      id: r.id,
      name: r.name,
      phone: r.phone ?? "",
      email: r.email ?? "",
      points: Number(r.points ?? 0),
      totalSpent: Number(r.total_spent ?? 0),
      visitCount: Number(r.visit_count ?? 0),
      notes: r.notes ?? "",
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    }));

    return NextResponse.json(customers);
  } catch (error) {
    console.error("Get customers error:", error);
    return NextResponse.json({ error: "Gagal memuat data pelanggan." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const session = await getSession();
    if (!session?.tenantId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = (await request.json()) as {
      name?: string;
      phone?: string;
      email?: string;
      notes?: string;
    };

    if (!body.name?.trim()) {
      return NextResponse.json({ error: "Nama pelanggan wajib diisi." }, { status: 400 });
    }

    const id = uuidv4();
    await pool.query(
      `INSERT INTO customers (id, tenant_id, name, phone, email, notes)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        id,
        session.tenantId,
        body.name.trim(),
        body.phone?.trim() || null,
        body.email?.trim() || null,
        body.notes?.trim() || null,
      ],
    );

    return NextResponse.json({ id, name: body.name.trim() }, { status: 201 });
  } catch (error) {
    console.error("Create customer error:", error);
    return NextResponse.json({ error: "Gagal menambah pelanggan." }, { status: 500 });
  }
}
