import { NextResponse } from "next/server"
import { query } from "@/lib/db"

export const runtime = "nodejs"

/** Public read-only performance history; writes remain behind /api/admin/performance. */
export async function GET() {
  try {
    const rows = await query<Record<string, unknown>>(
      "SELECT * FROM performance_stats ORDER BY year ASC, created_at ASC",
    )
    return NextResponse.json({ ok: true, data: rows }, { headers: { "Cache-Control": "no-store" } })
  } catch (err) {
    console.error("[performance GET] error:", err)
    return NextResponse.json({ ok: false, error: "Could not load performance history." }, { status: 500, headers: { "Cache-Control": "no-store" } })
  }
}
