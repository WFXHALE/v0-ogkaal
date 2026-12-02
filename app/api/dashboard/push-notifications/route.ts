import { NextRequest, NextResponse } from "next/server"
import { query, queryOne } from "@/lib/db"
import { getDashboardSession } from "@/lib/dashboard-session"

export const runtime = "nodejs"

type PushNotificationRow = {
  id: string
  type: string
  title: string
  body: string
  data: Record<string, string> | null
  read: boolean
  created_at: string
}

async function getRecipientIds(userId: string): Promise<string[]> {
  const user = await queryOne<{ id: string }>(
    "SELECT id FROM dashboard_users WHERE user_id = $1 LIMIT 1",
    [userId],
  )
  return Array.from(new Set([userId, user?.id].filter((value): value is string => Boolean(value))))
}

export async function GET(req: NextRequest) {
  const session = getDashboardSession(req)
  if (!session) {
    return NextResponse.json({ ok: false, error: "Sign in required" }, {
      status: 401,
      headers: { "Cache-Control": "no-store" },
    })
  }

  try {
    const recipientIds = await getRecipientIds(session.sub)
    const rows = await query<PushNotificationRow>(
      `SELECT id, type, title, body, data, read, created_at
       FROM push_notifications
       WHERE recipient_id = ANY($1::text[])
       ORDER BY created_at DESC
       LIMIT 40`,
      [recipientIds],
    )
    return NextResponse.json({ ok: true, data: rows }, {
      headers: { "Cache-Control": "private, no-store" },
    })
  } catch (error) {
    console.error("[push-notifications GET]", error)
    return NextResponse.json({ ok: false, error: "Could not load notifications." }, { status: 500 })
  }
}

export async function PATCH(req: NextRequest) {
  const session = getDashboardSession(req)
  if (!session) {
    return NextResponse.json({ ok: false, error: "Sign in required" }, {
      status: 401,
      headers: { "Cache-Control": "no-store" },
    })
  }

  try {
    const body = await req.json().catch(() => ({}))
    const recipientIds = await getRecipientIds(session.sub)

    if (body.markAll === true) {
      await query(
        "UPDATE push_notifications SET read = true WHERE recipient_id = ANY($1::text[]) AND read = false",
        [recipientIds],
      )
      return NextResponse.json({ ok: true })
    }

    const id = typeof body.id === "string" ? body.id.trim() : ""
    if (!id || id.length > 80) {
      return NextResponse.json({ ok: false, error: "A valid notification id is required." }, { status: 400 })
    }

    const updated = await query<{ id: string }>(
      "UPDATE push_notifications SET read = true WHERE id = $1 AND recipient_id = ANY($2::text[]) RETURNING id",
      [id, recipientIds],
    )
    if (!updated.length) {
      return NextResponse.json({ ok: false, error: "Notification not found." }, { status: 404 })
    }
    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error("[push-notifications PATCH]", error)
    return NextResponse.json({ ok: false, error: "Could not update notification." }, { status: 500 })
  }
}
