import { NextResponse } from "next/server";
import pool from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await pool.query("SELECT 1 AS ok");
    return NextResponse.json(
      {
        ok: true,
        service: "bro-pos",
        db: "ok",
        timestamp: new Date().toISOString(),
      },
      { status: 200 },
    );
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Database unreachable";
    return NextResponse.json(
      {
        ok: false,
        service: "bro-pos",
        db: "error",
        error: message,
        timestamp: new Date().toISOString(),
      },
      { status: 503 },
    );
  }
}
