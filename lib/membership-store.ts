// Membership and user dashboard data — Supabase-backed
// All column names match the LIVE database schema exactly.
import { createClient } from "@/lib/supabase/client"

export type MembershipPlan = "VIP" | "Mentorship" | "VIP Group" | "Free"
export type MembershipStatus = "active" | "pending" | "expired" | "none"

// ── Types ─────────────────────────────────────────────────────────────────────

export interface Membership {
  id: string
  userId: string
  userEmail: string
  userName: string
  plan: MembershipPlan
  status: MembershipStatus
  joinDate: string       // maps to joined_at
  expiryDate: string | null // maps to expires_at
  amountPaid?: string    // maps to amount
  notes?: string
  createdAt: string
}

export interface VipSignal {
  id: string
  pair: string
  entry: string
  stopLoss: string      // maps to stop_loss
  takeProfit: string    // maps to take_profit (single col)
  direction: "BUY" | "SELL"
  status: "active" | "hit_tp" | "hit_sl" | "cancelled"
  result?: string
  pips?: number
  source?: string
  notes?: string
  createdAt: string
}

export interface PerformanceStat {
  id: string
  month: string         // "Jan", "Feb", etc — maps to month col
  year: number          // maps to year col
  profitPercent: number // maps to profit_pct
  winRate: number       // maps to win_rate
  totalTrades: number   // maps to total_trades
  wins: number          // maps to wins
  losses: number        // maps to losses
  notes?: string
  createdAt: string
}

export interface UserPerformanceOverride {
  id: string
  userEmail: string      // maps to user_email
  fundedPassed: number   // maps to funded_passed
  fundedBreached: number // maps to funded_breached
  totalPayouts: number   // maps to total_payouts
  totalReturn: number    // maps to total_return
  avgWinRate: number     // maps to avg_win_rate
  totalTrades: number    // maps to total_trades
  updatedAt: string
}

export interface Certificate {
  id: string
  userEmail: string  // maps to user_email
  title: string
  description?: string
  imageUrl: string   // maps to image_url
  createdAt: string
}

export interface TradingAccount {
  id: string
  userId: string
  userEmail: string
  brokerName: string      // maps to broker_name
  accountType: string     // maps to account_type
  accountBalance: number  // maps to account_balance
  initialDeposit: number  // maps to initial_deposit
  currentProfit: number   // maps to current_profit
  profitTarget: number    // maps to profit_target
  notes?: string
  createdAt: string
}

export interface JournalEntry {
  id: string
  userId: string
  userEmail: string
  pair: string
  entryPrice: number    // maps to entry_price
  exitPrice?: number    // maps to exit_price
  profitLoss?: number   // maps to profit_loss
  tradeNotes?: string   // maps to trade_notes
  screenshotUrl?: string // maps to screenshot_url
  tradeDate: string     // maps to trade_date
  createdAt: string
}

// ── Memberships ───────────────────────────────────────────────────────────────

export async function getMemberships(): Promise<Membership[]> {
  try {
    const response = await fetch("/api/admin/memberships", { cache: "no-store" })
    const payload = await response.json()
    if (!response.ok || !payload.ok) return []
    return (payload.data ?? []) as Membership[]
  } catch (err) {
    console.error("[membership-store] getMemberships:", err)
    return []
  }
}

export async function getMembershipByEmail(email: string): Promise<Membership | null> {
  const memberships = await getMemberships()
  return memberships.find(m => m.userEmail.toLowerCase() === email.toLowerCase()) ?? null
}

export async function getMembershipByUserId(userId: string): Promise<Membership | null> {
  const memberships = await getMemberships()
  return memberships.find(m => m.userId === userId) ?? null
}

export async function updateMembershipStatus(id: string, status: MembershipStatus, expiresAt?: string, joinedAt?: string): Promise<boolean> {
  try {
    const response = await fetch("/api/admin/memberships", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status, expiresAt, joinedAt }),
    })
    const payload = await response.json()
    return response.ok && Boolean(payload.ok)
  } catch (err) {
    console.error("[membership-store] updateMembershipStatus:", err)
    return false
  }
}

// ── Approve payment → activate membership with correct dates ──────────────────

const PLAN_DURATIONS_MONTHS: Record<string, number> = {
  "VIP":           1,
  "VIP Group":     1,
  "Mentorship 1.0": 2,
  "Mentorship 2.0": 3,
  "Mentorship":    2, // default fallback for generic mentorship
}

export async function approveMembership(
  membershipId: string,
  plan: string,
  submissionId?: string,
): Promise<{ joinedAt: string; expiresAt: string } | null> {
  const now = new Date()
  const joinedAt = now.toISOString()
  const durationMonths = PLAN_DURATIONS_MONTHS[plan] ?? 1
  const expiry = new Date(now)
  expiry.setMonth(expiry.getMonth() + durationMonths)
  const expiresAt = expiry.toISOString()

  try {
    const response = await fetch("/api/admin/memberships", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: membershipId, status: "active", joinedAt, expiresAt }),
    })
    const payload = await response.json()
    if (!response.ok || !payload.ok) return null

    if (submissionId) {
      const submissionResponse = await fetch("/api/admin/submissions", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: submissionId, status: "approved" }),
      })
      if (!submissionResponse.ok) console.error("[membership-store] membership activated but submission status update failed.")
    }
    return { joinedAt, expiresAt }
  } catch (err) {
    console.error("[membership-store] approveMembership:", err)
    return null
  }
}

// ── VIP Signals ───────────────────────────────────────────────────────────────

export async function getVipSignals(): Promise<VipSignal[]> {
  try {
    const response = await fetch("/api/admin/signals", { cache: "no-store" })
    const payload = await response.json()
    if (!response.ok || !payload.ok) return []
    return (payload.data ?? []) as VipSignal[]
  } catch (err) {
    console.error("[membership-store] getVipSignals:", err)
    return []
  }
}

export async function createSignal(s: Omit<VipSignal, "id" | "createdAt">): Promise<VipSignal | null> {
  try {
    const response = await fetch("/api/admin/signals", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(s),
    })
    const payload = await response.json()
    return response.ok && payload.ok ? payload.data as VipSignal : null
  } catch (err) {
    console.error("[membership-store] createSignal:", err)
    return null
  }
}

export async function updateSignalStatus(id: string, status: VipSignal["status"], result?: string): Promise<boolean> {
  try {
    const response = await fetch("/api/admin/signals", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status, result }),
    })
    const payload = await response.json()
    return response.ok && Boolean(payload.ok)
  } catch (err) {
    console.error("[membership-store] updateSignalStatus:", err)
    return false
  }
}

export async function deleteSignal(id: string): Promise<boolean> {
  try {
    const response = await fetch("/api/admin/signals", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    })
    const payload = await response.json()
    return response.ok && Boolean(payload.ok)
  } catch (err) {
    console.error("[membership-store] deleteSignal:", err)
    return false
  }
}

// ── Performance Stats ─────────────────────────────────────────────────────────

export async function getPerformanceStats(): Promise<PerformanceStat[]> {
  try {
    const response = await fetch("/api/performance", { cache: "no-store" })
    const payload = await response.json()
    if (!response.ok || !payload.ok) return []
    return (payload.data ?? []).map(mapStat)
  } catch (err) {
    console.error("[membership-store] getPerformanceStats:", err)
    return []
  }
}

export async function upsertPerformanceStat(s: Omit<PerformanceStat, "id" | "createdAt">): Promise<boolean> {
  try {
    const response = await fetch("/api/admin/performance", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(s),
    })
    const payload = await response.json()
    return response.ok && Boolean(payload.ok)
  } catch (err) {
    console.error("[membership-store] upsertPerformanceStat:", err)
    return false
  }
}

function mapStat(row: Record<string, unknown>): PerformanceStat {
  return {
    id: String(row.id),
    month: String(row.month ?? ""),
    year: Number(row.year ?? new Date().getFullYear()),
    profitPercent: Number(row.profit_pct ?? 0),
    winRate: Number(row.win_rate ?? 0),
    totalTrades: Number(row.total_trades ?? 0),
    wins: Number(row.wins ?? 0),
    losses: Number(row.losses ?? 0),
    notes: row.notes ? String(row.notes) : undefined,
    createdAt: String(row.created_at ?? ""),
  }
}

// ── User Performance Overrides ────────────────────────────────────────────────

export async function getUserPerformanceOverride(userEmail: string): Promise<UserPerformanceOverride | null> {
  const supabase = createClient()
  const { data, error } = await supabase
    .from("user_performance_overrides")
    .select("*")
    .eq("user_email", userEmail)
    .single()
  if (error) return null
  return data ? mapOverride(data) : null
}

export async function upsertUserPerformanceOverride(o: Omit<UserPerformanceOverride, "id" | "updatedAt">): Promise<boolean> {
  const supabase = createClient()
  const { error } = await supabase.from("user_performance_overrides").upsert({
    user_email: o.userEmail,
    funded_passed: o.fundedPassed,
    funded_breached: o.fundedBreached,
    total_payouts: o.totalPayouts,
    total_return: o.totalReturn,
    avg_win_rate: o.avgWinRate,
    total_trades: o.totalTrades,
    updated_at: new Date().toISOString(),
  }, { onConflict: "user_email" })
  return !error
}

function mapOverride(row: Record<string, unknown>): UserPerformanceOverride {
  return {
    id: String(row.id),
    userEmail: String(row.user_email ?? ""),
    fundedPassed: Number(row.funded_passed ?? 0),
    fundedBreached: Number(row.funded_breached ?? 0),
    totalPayouts: Number(row.total_payouts ?? 0),
    totalReturn: Number(row.total_return ?? 0),
    avgWinRate: Number(row.avg_win_rate ?? 0),
    totalTrades: Number(row.total_trades ?? 0),
    updatedAt: String(row.updated_at ?? ""),
  }
}

// ── Certificates ──────────────────────────────────────────────────────────────

export async function getCertificates(userEmail: string): Promise<Certificate[]> {
  const supabase = createClient()
  const { data, error } = await supabase
    .from("certificates")
    .select("*")
    .eq("user_email", userEmail)
    .order("created_at", { ascending: false })
  if (error) { console.error("[membership-store] getCertificates:", error); return [] }
  return (data || []).map(mapCertificate)
}

export async function getAllCertificates(): Promise<Certificate[]> {
  const supabase = createClient()
  const { data, error } = await supabase
    .from("certificates")
    .select("*")
    .order("created_at", { ascending: false })
  if (error) { console.error("[membership-store] getAllCertificates:", error); return [] }
  return (data || []).map(mapCertificate)
}

export async function createCertificate(c: Omit<Certificate, "id" | "createdAt">): Promise<Certificate | null> {
  const supabase = createClient()
  const { data, error } = await supabase
    .from("certificates")
    .insert({ user_email: c.userEmail, title: c.title, description: c.description, image_url: c.imageUrl })
    .select()
    .single()
  if (error) { console.error("[membership-store] createCertificate:", error); return null }
  return data ? mapCertificate(data) : null
}

export async function deleteCertificate(id: string): Promise<boolean> {
  const supabase = createClient()
  const { error } = await supabase.from("certificates").delete().eq("id", id)
  return !error
}

function mapCertificate(row: Record<string, unknown>): Certificate {
  return {
    id: String(row.id),
    userEmail: String(row.user_email ?? ""),
    title: String(row.title ?? ""),
    description: row.description ? String(row.description) : undefined,
    imageUrl: String(row.image_url ?? ""),
    createdAt: String(row.created_at ?? ""),
  }
}

// ── Trading Accounts ──────────────────────────────────────────────────────────

export async function getTradingAccounts(userId: string): Promise<TradingAccount[]> {
  const supabase = createClient()
  const { data, error } = await supabase
    .from("trading_accounts")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
  if (error) { console.error("[membership-store] getTradingAccounts:", error); return [] }
  return (data || []).map(mapTradingAccount)
}

export async function createTradingAccount(a: Omit<TradingAccount, "id" | "createdAt">): Promise<TradingAccount | null> {
  const supabase = createClient()
  const { data, error } = await supabase
    .from("trading_accounts")
    .insert({
      user_id: a.userId,
      user_email: a.userEmail,
      broker_name: a.brokerName,
      account_type: a.accountType,
      account_balance: a.accountBalance,
      initial_deposit: a.initialDeposit,
      current_profit: a.currentProfit,
      profit_target: a.profitTarget,
      notes: a.notes,
    })
    .select()
    .single()
  if (error) { console.error("[membership-store] createTradingAccount:", error); return null }
  return data ? mapTradingAccount(data) : null
}

export async function deleteTradingAccount(id: string): Promise<boolean> {
  const supabase = createClient()
  const { error } = await supabase.from("trading_accounts").delete().eq("id", id)
  return !error
}

function mapTradingAccount(row: Record<string, unknown>): TradingAccount {
  return {
    id: String(row.id),
    userId: String(row.user_id ?? ""),
    userEmail: String(row.user_email ?? ""),
    brokerName: String(row.broker_name ?? ""),
    accountType: String(row.account_type ?? "live"),
    accountBalance: Number(row.account_balance ?? 0),
    initialDeposit: Number(row.initial_deposit ?? 0),
    currentProfit: Number(row.current_profit ?? 0),
    profitTarget: Number(row.profit_target ?? 0),
    notes: row.notes ? String(row.notes) : undefined,
    createdAt: String(row.created_at ?? ""),
  }
}

// ── Trading Journal ───────────────────────────────────────────────────────────

export async function getJournalEntries(userId: string): Promise<JournalEntry[]> {
  const supabase = createClient()
  const { data, error } = await supabase
    .from("trading_journal")
    .select("*")
    .eq("user_id", userId)
    .order("trade_date", { ascending: false })
  if (error) { console.error("[membership-store] getJournalEntries:", error); return [] }
  return (data || []).map(mapJournalEntry)
}

export async function createJournalEntry(e: Omit<JournalEntry, "id" | "createdAt">): Promise<JournalEntry | null> {
  const supabase = createClient()
  const { data, error } = await supabase
    .from("trading_journal")
    .insert({
      user_id: e.userId,
      user_email: e.userEmail,
      pair: e.pair,
      entry_price: e.entryPrice,
      exit_price: e.exitPrice,
      profit_loss: e.profitLoss,
      trade_notes: e.tradeNotes,
      screenshot_url: e.screenshotUrl,
      trade_date: e.tradeDate,
    })
    .select()
    .single()
  if (error) { console.error("[membership-store] createJournalEntry:", error); return null }
  return data ? mapJournalEntry(data) : null
}

export async function deleteJournalEntry(id: string): Promise<boolean> {
  const supabase = createClient()
  const { error } = await supabase.from("trading_journal").delete().eq("id", id)
  return !error
}

function mapJournalEntry(row: Record<string, unknown>): JournalEntry {
  return {
    id: String(row.id),
    userId: String(row.user_id ?? ""),
    userEmail: String(row.user_email ?? ""),
    pair: String(row.pair ?? ""),
    entryPrice: Number(row.entry_price ?? 0),
    exitPrice: row.exit_price != null ? Number(row.exit_price) : undefined,
    profitLoss: row.profit_loss != null ? Number(row.profit_loss) : undefined,
    tradeNotes: row.trade_notes ? String(row.trade_notes) : undefined,
    screenshotUrl: row.screenshot_url ? String(row.screenshot_url) : undefined,
    tradeDate: String(row.trade_date ?? ""),
    createdAt: String(row.created_at ?? ""),
  }
}
