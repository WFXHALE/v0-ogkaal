import { NextRequest, NextResponse } from "next/server"
import { query, queryOne } from "@/lib/db"
import { getDashboardSession } from "@/lib/dashboard-session"
import { requireAdminApi } from "@/lib/require-admin-api"

function normalize(r: Record<string, unknown>) {
  return {
    id:                 r.id,
    userId:             r.user_id        ?? "",
    type:               r.type           ?? "other",
    name:               r.name           ?? "",
    email:              r.email          ?? "",
    phone:              r.phone          ?? "",
    telegram:           r.telegram       ?? "",
    paymentMethod:      r.payment_method ?? "",
    amount:             r.amount         ?? "",
    utr:                r.utr            ?? "",
    screenshotUrl:      r.screenshot_url ?? "",
    ipAddress:          r.ip_address     ?? "",
    location:           r.location       ?? "",
    walletAddress:      r.wallet_address ?? "",
    upiId:              r.upi_id         ?? "",
    inrEquivalent:      r.inr_equivalent ?? "",
    amountPaid:         r.amount_paid    ?? "",
    details:            r.details        ?? {},
    status:             r.status         ?? "pending",
    notificationStatus: r.notification_status ?? "READ",
    createdAt:          r.created_at,
  }
}

const ALLOWED_SUBMISSION_TYPES = new Set(["usdt_p2p", "funded_account", "mentorship", "vip_membership", "support", "other"])

export async function POST(req: NextRequest) {
  try {
    const b = await req.json()
    const type = String(b.type ?? "")
    if (!ALLOWED_SUBMISSION_TYPES.has(type)) {
      return NextResponse.json({ ok: false, error: "Unsupported submission type." }, { status: 400 })
    }

    // Never trust a client-supplied owner ID. Only the signed dashboard cookie
    // can associate this public submission with a dashboard account.
    const userId = getDashboardSession(req)?.sub ?? null
    const ipAddress = req.headers.get("x-real-ip")
      || req.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
      || "Unknown"
    const location = [
      req.headers.get("x-vercel-ip-city"),
      req.headers.get("x-vercel-ip-country-region"),
      req.headers.get("x-vercel-ip-country"),
    ].filter(Boolean).join(", ") || "Unknown"

    const submittedUtr = String(b.utr ?? "").trim()
    let duplicateUtr = false
    if (submittedUtr) {
      const existing = await queryOne(
        `SELECT id FROM admin_submissions WHERE LOWER(TRIM(utr)) = LOWER(TRIM($1))
         UNION ALL SELECT id FROM usdt_buy_requests WHERE LOWER(TRIM(transaction_id)) = LOWER(TRIM($1))
         UNION ALL SELECT id FROM usdt_sell_requests WHERE LOWER(TRIM(transaction_id)) = LOWER(TRIM($1))
         LIMIT 1`,
        [submittedUtr],
      )
      duplicateUtr = Boolean(existing)
      if (duplicateUtr) {
        return NextResponse.json({ ok: false, error: "This payment reference has already been submitted." }, { status: 409 })
      }
    }
    await query(
      `INSERT INTO admin_submissions
        (type, name, email, phone, telegram, details, status,
         ip_address, location, wallet_address, upi_id,
         inr_equivalent, amount_paid, screenshot_url,
         payment_method, amount, utr, user_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)`,
      [
        type,
        b.name           ?? null,
        b.email          ?? null,
        b.phone          ?? null,
        b.telegram       ?? null,
        JSON.stringify(b.details ?? {}),
        "pending",
        ipAddress,
        location,
        b.wallet_address ?? null,
        b.upi_id         ?? null,
        b.inr_equivalent ?? null,
        b.amount_paid    ?? null,
        b.screenshot_url ?? null,
        b.payment_method ?? b.paymentMethod ?? null,
        b.amount         ?? null,
        b.utr            ?? null,
        userId,
      ],
    )
    return NextResponse.json({ ok: true, duplicateUtr, status: "pending" })
  } catch (err) {
    console.error("[submissions POST] error:", err)
    return NextResponse.json({ ok: false, error: String(err) }, { status: 500 })
  }
}

export async function GET(req: NextRequest) {
  const denied = await requireAdminApi(req)
  if (denied) return denied
  try {
    const rows = await query(
      "SELECT * FROM admin_submissions ORDER BY created_at DESC LIMIT 500",
    )
    return NextResponse.json({ ok: true, data: rows.map(normalize) })
  } catch (err) {
    console.error("[submissions GET] error:", err)
    return NextResponse.json({ ok: false, error: String(err) }, { status: 500 })
  }
}

export async function PATCH(req: NextRequest) {
  const denied = await requireAdminApi(req)
  if (denied) return denied
  try {
    const { id, status, notification_status } = await req.json()
    if (!id) return NextResponse.json({ ok: false, error: "Missing id" }, { status: 400 })

    const sets: string[] = []
    const params: unknown[] = []

    if (status) {
      const valid = ["pending", "approved", "rejected", "completed", "dismissed", "deleted"]
      if (!valid.includes(status)) {
        return NextResponse.json({ ok: false, error: `Invalid status: ${status}` }, { status: 400 })
      }
      params.push(status); sets.push(`status = $${params.length}`)
    }
    if (notification_status) {
      params.push(notification_status); sets.push(`notification_status = $${params.length}`)
    }
    if (!sets.length) {
      return NextResponse.json({ ok: false, error: "Nothing to update" }, { status: 400 })
    }

    params.push(id)
    await query(
      `UPDATE admin_submissions SET ${sets.join(", ")} WHERE id = $${params.length}`,
      params,
    )
    return NextResponse.json({ ok: true })
  } catch (err) {
    return NextResponse.json({ ok: false, error: String(err) }, { status: 500 })
  }
}

export async function DELETE(req: NextRequest) {
  const denied = await requireAdminApi(req)
  if (denied) return denied
  try {
    const { id } = await req.json()
    if (!id) return NextResponse.json({ ok: false, error: "Missing id" }, { status: 400 })
    await query("DELETE FROM admin_submissions WHERE id = $1", [id])
    return NextResponse.json({ ok: true })
  } catch (err) {
    return NextResponse.json({ ok: false, error: String(err) }, { status: 500 })
  }
}

// Suppress unused import warning
void queryOne
