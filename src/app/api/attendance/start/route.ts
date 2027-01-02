import { NextResponse } from "next/server";
import { v4 as uuidv4 } from "uuid";
import pool from "@/lib/db";
import { getSession } from "@/lib/auth";
import type { RowDataPacket } from "@/lib/db";

export async function POST(request: Request) {
  try {
    const session = await getSession();
    if (!session?.tenantId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = (await request.json().catch(() => ({}))) as {
      branchId?: string;
      openingCash?: number;
    };

    const openingCash = Math.max(0, Number(body.openingCash) || 0);
    const branchId = body.branchId || "main";

    // Identitas diambil langsung dari session (anti spoofing)
    const [active] = await pool.query<RowDataPacket[]>(
      "SELECT id FROM attendance WHERE tenant_id = ? AND user_id = ? AND status = 'active' LIMIT 1",
      [session.tenantId, session.uid],
    );

    if (active.length > 0) {
      return NextResponse.json(
        { error: "Shift kamu masih aktif. Akhiri shift sebelum mulai lagi." },
        { status: 400 },
      );
    }

    const id = uuidv4();
    await pool.query(
      `INSERT INTO attendance (id, tenant_id, user_id, user_name, role, branch_id, status, opening_cash)
       VALUES (?, ?, ?, ?, ?, ?, 'active', ?)`,
      [id, session.tenantId, session.uid, session.name, session.role, branchId, openingCash],
    );

    const { logActivity } = await import("@/lib/activity");
    await logActivity({
      tenantId: session.tenantId,
      userId: session.uid,
      userName: session.name,
      action: "SHIFT_START",
      description: `Memulai shift di cabang ${branchId} dengan modal awal Rp${openingCash.toLocaleString("id-ID")}`,
      metadata: { shiftId: id, branchId, openingCash },
    });

    return NextResponse.json({ id, openingCash }, { status: 201 });
  } catch (error) {
    console.error("Start shift error:", error);
    return NextResponse.json(
      { error: "Gagal memulai shift." },
      { status: 500 },
    );
  }
}
