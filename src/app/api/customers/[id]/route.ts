import { NextResponse, type NextRequest } from "next/server";
import pool from "@/lib/db";
import { getSession } from "@/lib/auth";
import { requireManagerSession } from "@/lib/rbac";

type Params = { params: Promise<{ id: string }> };

export async function PUT(request: NextRequest, { params }: Params) {
  try {
    const session = await getSession();
    if (!session?.tenantId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const body = (await request.json()) as {
      name?: string;
      phone?: string;
      email?: string;
      points?: number;
      notes?: string;
    };

    if (!body.name?.trim()) {
      return NextResponse.json({ error: "Nama pelanggan wajib diisi." }, { status: 400 });
    }

    await pool.query(
      `UPDATE customers
       SET name = ?, phone = ?, email = ?, notes = ?, updated_at = NOW()
       WHERE id = ? AND tenant_id = ?`,
      [
        body.name.trim(),
        body.phone?.trim() || null,
        body.email?.trim() || null,
        body.notes?.trim() || null,
        id,
        session.tenantId,
      ],
    );

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Update customer error:", error);
    return NextResponse.json({ error: "Gagal memperbarui pelanggan." }, { status: 500 });
  }
}

export async function DELETE(_request: NextRequest, { params }: Params) {
  try {
    const session = await getSession();
    const denied = requireManagerSession(session);
    if (denied) return denied;

    const { id } = await params;
    await pool.query(
      "DELETE FROM customers WHERE id = ? AND tenant_id = ?",
      [id, session!.tenantId],
    );

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Delete customer error:", error);
    return NextResponse.json({ error: "Gagal menghapus pelanggan." }, { status: 500 });
  }
}
