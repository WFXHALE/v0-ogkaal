import { NextRequest, NextResponse } from "next/server"
import { query } from "@/lib/db"
import { getDashboardSession } from "@/lib/dashboard-session"

export const runtime = "nodejs"

export async function GET(req: NextRequest) {
  const session = getDashboardSession(req)
  if (!session) {
    return NextResponse.json({ ok: false, error: "Sign in required" }, { status: 401, headers: { "Cache-Control": "no-store" } })
  }

  try {
    const [memberships, payments, buyOrders, sellOrders] = await Promise.all([
      query<Record<string, unknown>>(
        `SELECT id, user_id, email, name, plan, status, joined_at, expires_at, amount, notes, created_at
         FROM memberships
         WHERE user_id = $1 OR (NULLIF(user_id::text, '') IS NULL AND LOWER(email) = LOWER($2))
         ORDER BY created_at DESC
         LIMIT 100`,
        [session.sub, session.email],
      ),
      query<Record<string, unknown>>(
        `SELECT id, created_at, payment_method, amount, utr, status, type
         FROM admin_submissions
         WHERE user_id = $1 OR (NULLIF(user_id::text, '') IS NULL AND LOWER(email) = LOWER($2))
         ORDER BY created_at DESC
         LIMIT 30`,
        [session.sub, session.email],
      ),
      query<Record<string, unknown>>(
        `SELECT * FROM usdt_buy_requests
         WHERE user_id = $1 OR (NULLIF(user_id::text, '') IS NULL AND LOWER(email) = LOWER($2))
         ORDER BY created_at DESC
         LIMIT 100`,
        [session.sub, session.email],
      ),
      query<Record<string, unknown>>(
        `SELECT * FROM usdt_sell_requests
         WHERE user_id = $1 OR (NULLIF(user_id::text, '') IS NULL AND LOWER(email) = LOWER($2))
         ORDER BY created_at DESC
         LIMIT 100`,
        [session.sub, session.email],
      ),
    ])

    const normalizeOrder = (row: Record<string, unknown>) => ({
      ...row,
      amount: row.amount ?? row.amount_usdt ?? "",
      rate: row.rate ?? row.rate_inr ?? "",
    })

    return NextResponse.json(
      {
        ok: true,
        memberships,
        payments,
        buyOrders: buyOrders.map(normalizeOrder),
        sellOrders: sellOrders.map(normalizeOrder),
      },
      { headers: { "Cache-Control": "private, no-store" } },
    )
  } catch (err) {
    console.error("[dashboard/overview] error:", err)
    return NextResponse.json({ ok: false, error: "Could not load dashboard data." }, { status: 500, headers: { "Cache-Control": "no-store" } })
  }
}
