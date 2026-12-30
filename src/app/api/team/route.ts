import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { v4 as uuidv4 } from "uuid";
import pool from "@/lib/db";
import { getSession } from "@/lib/auth";
import type { RowDataPacket } from "@/lib/db";

export async function GET() {
  try {
    const session = await getSession();
    if (!session?.tenantId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT m.*, u.email as user_email FROM members m
       LEFT JOIN users u ON u.id = m.user_id
       WHERE m.tenant_id = ?
       ORDER BY m.joined_at ASC`,
      [session.tenantId],
    );

    const members = rows.map((r) => ({
      id: r.id,
      uid: r.user_id,
      email: r.email,
      name: r.name,
      role: r.role,
      branchIds:
        typeof r.branch_ids === "string"
          ? JSON.parse(r.branch_ids)
          : r.branch_ids ?? [],
      status: r.status,
      joinedAt: r.joined_at,
    }));

    return NextResponse.json(members);
  } catch (error) {
    console.error("Get team members error:", error);
    return NextResponse.json(
      { error: "Gagal memuat anggota tim." },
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

    if (session.role !== "owner" && session.role !== "admin") {
      return NextResponse.json({ error: "Hanya Owner atau Admin yang dapat menambahkan karyawan." }, { status: 403 });
    }

    const { email, password, name, role, branchIds } = (await request.json()) as {
      email?: string;
      password?: string;
      name?: string;
      role?: string;
      branchIds?: string[];
    };

    if (!email || !password || !name || !role) {
      return NextResponse.json(
        { error: "Semua field (nama, email, password, role) wajib diisi." },
        { status: 400 },
      );
    }

    if (password.length < 6) {
      return NextResponse.json(
        { error: "Password minimal 6 karakter." },
        { status: 400 },
      );
    }

    // Check if limit exceeded (optional, but good practice).
    // Let's assume there is a max_users limit based on plan.
    const [tenantRows] = await pool.query<RowDataPacket[]>(
      `SELECT t.plan, p.max_users FROM tenants t
       JOIN plans p ON t.plan = p.id
       WHERE t.id = ? LIMIT 1`,
      [session.tenantId]
    );

    if (tenantRows[0]) {
      const maxUsers = tenantRows[0].max_users;
      const [countRows] = await pool.query<RowDataPacket[]>(
        "SELECT COUNT(*) as count FROM members WHERE tenant_id = ?",
        [session.tenantId]
      );
      if (countRows[0].count >= maxUsers) {
        return NextResponse.json(
          { error: `Batas maksimal user (${maxUsers}) untuk plan Anda telah tercapai.` },
          { status: 403 }
        );
      }
    }

    // Check if email already registered globally
    const [existing] = await pool.query<RowDataPacket[]>(
      "SELECT id FROM users WHERE email = ? LIMIT 1",
      [email],
    );

    if (existing.length > 0) {
      return NextResponse.json(
        { error: "Email ini sudah terdaftar di sistem. Gunakan email lain." },
        { status: 409 },
      );
    }

    const userId = uuidv4();
    const memberId = uuidv4();
    const passwordHash = await bcrypt.hash(password, 12);
    
    // We can default branchIds to ["*"] if not provided
    const branches = branchIds && branchIds.length > 0 ? branchIds : ["*"];

    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();

      // Buat user
      await conn.query(
        `INSERT INTO users (id, email, name, password_hash, default_tenant_id)
         VALUES (?, ?, ?, ?, ?)`,
        [userId, email, name, passwordHash, session.tenantId],
      );

      // Buat membership
      await conn.query(
        `INSERT INTO members (id, tenant_id, user_id, email, name, role, branch_ids, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'active')`,
        [memberId, session.tenantId, userId, email, name, role, JSON.stringify(branches)],
      );

      await conn.commit();
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }

    return NextResponse.json({ id: memberId, userId }, { status: 201 });
  } catch (error) {
    console.error("Add employee error:", error);
    return NextResponse.json(
      { error: "Terjadi kesalahan saat menambahkan karyawan." },
      { status: 500 },
    );
  }
}
