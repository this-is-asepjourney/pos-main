import { NextResponse } from "next/server";
import type { SessionPayload } from "@/lib/auth";

export function isManagerRole(role?: string | null): boolean {
  return role === "owner" || role === "admin";
}

export function requireTenantSession(session: SessionPayload | null): NextResponse | null {
  if (!session?.tenantId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return null;
}

export function requireManagerSession(session: SessionPayload | null): NextResponse | null {
  if (!session?.tenantId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!isManagerRole(session.role) && !session.isSuperAdmin) {
    return NextResponse.json(
      { error: "Akses ditolak: hanya Owner atau Admin yang diizinkan." },
      { status: 403 },
    );
  }
  return null;
}
