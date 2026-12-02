import { NextRequest, NextResponse } from "next/server"
import { queryOne } from "@/lib/db"
import { getDashboardSession } from "@/lib/dashboard-session"

/**
 * Return only the signed-in dashboard user's latest membership.
 * Ownership is derived from the HttpOnly dashboard session, never query parameters.
 */
export async function GET(req: NextRequest) {
  const session = getDashboardSession(req)
  if (!session) {
    return NextResponse.json(
      { ok: false, error: "Sign in required" },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    )
  }

  try {
    const membership = await queryOne<Record<string, unknown>>(
      `SELECT id, user_id, email, name, plan, status, joined_at, expires_at, amount, notes, created_at
       FROM memberships
       WHERE user_id = $1 OR (NULLIF(user_id::text, '') IS NULL AND LOWER(email) = LOWER($2))
       ORDER BY created_at DESC
       LIMIT 1`,
      [session.sub, session.email],
    )

    if (!membership) {
      return NextResponse.json(
        { ok: true, membership: null },
        { headers: { "Cache-Control": "private, no-store" } },
      )
    }

    const expiry = membership.expires_at ? Date.parse(String(membership.expires_at)) : Number.NaN
    const expired = Number.isFinite(expiry) && expiry <= Date.now()
    const status = expired ? "expired" : String(membership.status ?? "none")

    return NextResponse.json(
      {
        ok: true,
        membership: {
          id: membership.id,
          userId: membership.user_id ?? "",
          userEmail: membership.email ?? "",
          userName: membership.name ?? "",
          plan: membership.plan ?? "Free",
          status,
          joinDate: membership.joined_at ?? membership.created_at ?? "",
          expiryDate: membership.expires_at ?? null,
          amountPaid: membership.amount ?? null,
        },
      },
      { headers: { "Cache-Control": "private, no-store" } },
    )
  } catch (err) {
    console.error("[memberships/check] error:", err)
    return NextResponse.json({ ok: false, error: "Could not load membership status." }, { status: 500 })
  }
}
