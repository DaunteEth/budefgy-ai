import { NextRequest, NextResponse } from 'next/server'
import { supabaseFromRequest } from '@/lib/supabase-from-request'
import type { Database } from '@/lib/supabase/types'

function ok(data: any, status = 200) {
  return new Response(JSON.stringify({ ok: true, data }), { status, headers: { 'Content-Type': 'application/json' } })
}
function err(message: string, status = 400) {
  return new Response(JSON.stringify({ ok: false, error: message }), { status })
}

function normDesc(s?: string | null) {
  const t = (s || '').toLowerCase().trim()
  // strip numbers and compress spaces (keep letters and common punctuation)
  return t.replace(/\d+/g, '').replace(/\s{2,}/g, ' ').trim()
}

function inferCadence(dates: string[]): string | null {
  if (!dates || dates.length < 2) return null
  const ms = dates.map(d => new Date(d).getTime()).filter(Number.isFinite).sort((a,b)=>a-b)
  if (ms.length < 2) return null
  const gaps = ms.slice(1).map((t,i) => (t - ms[i]) / (24*60*60*1000))
  const avg = gaps.reduce((a,b)=>a+b,0) / gaps.length
  if (avg > 330 && avg < 395) return 'annual'
  if (avg > 80 && avg < 110) return 'quarterly'
  if (avg > 40 && avg < 60) return 'semi_monthly'
  if (avg > 20 && avg < 40) return 'monthly'
  if (avg > 10 && avg < 20) return 'biweekly'
  if (avg > 6 && avg < 10) return 'weekly'
  return null
}

export async function GET(req: NextRequest) {
  try {
    const db = supabaseFromRequest(req)
    const { data: me } = await db.auth.getUser()
    const userId = me.user?.id
    if (!userId) return err('Unauthorized', 401)

    const url = new URL(req.url)
    const sinceDays = Math.max(30, Math.min(365, Number(url.searchParams.get('sinceDays') || 120)))
    const since = new Date(Date.now() - sinceDays*24*60*60*1000).toISOString()

    // Pull recent transactions (both plaid + manual)
    const { data: tx, error } = await db
      .from('transactions' as any)
      .select('description,merchant,amount,occurred_at,posted_at,txn_type')
      .gte('posted_at', since)
      .eq('user_id', userId)
      .order('posted_at', { ascending: false })
      .limit(2000)
    if (error) return err(error.message, 500)
    if (!Array.isArray(tx)) return err('Unexpected response from transactions snapshot', 500)

    type TxRow = Pick<Database['public']['Tables']['transactions']['Row'], 'description' | 'merchant' | 'amount' | 'occurred_at' | 'posted_at' | 'txn_type'>
    type MapItem = { dates: string[]; amounts: number[]; label: string }

    const rows = tx as TxRow[]
    const byKey = new Map<string, MapItem>()
    for (const row of rows) {
      const label = (row.description || row.merchant || '').trim() || 'transaction'
      const key = normDesc(label)
      if (!key) continue
      let item = byKey.get(key)
      if (!item) {
        item = { dates: [], amounts: [], label }
        byKey.set(key, item)
      }
      const occurred = row.occurred_at || row.posted_at
      if (occurred) item.dates.push(occurred)
      if (typeof row.amount === 'number') item.amounts.push(Number(row.amount))
    }

    const candidates: any[] = []
    for (const { label, dates, amounts } of byKey.values()) {
      const cadence = inferCadence(dates)
      if (!cadence) continue
      const n = amounts.length || 1
      const avg = amounts.reduce((a,b)=>a+Math.abs(b||0),0) / n
      const debits = amounts.filter(a => (a||0) > 0).length
      const credits = amounts.filter(a => (a||0) < 0).length
      const type = debits >= credits ? 'expense' : 'income'
      const last = dates.map(d=>new Date(d).getTime()).filter(Number.isFinite).sort((a,b)=>b-a)[0]
      const days = cadence === 'weekly' ? 7 : cadence === 'biweekly' ? 14 : cadence === 'semi_monthly' ? 45/2 : cadence === 'monthly' ? 30 : cadence === 'quarterly' ? 90 : 365
      const next_due_at = isFinite(last) ? new Date(last + days*24*60*60*1000).toISOString() : null
      candidates.push({ name: label, type, amount: Math.round(avg * 100) / 100, cadence, next_due_at })
    }

    candidates.sort((a,b)=>{
      const ta = a.next_due_at ? new Date(a.next_due_at).getTime() : Infinity
      const tb = b.next_due_at ? new Date(b.next_due_at).getTime() : Infinity
      return ta - tb
    })

    return ok({ count: candidates.length, items: candidates.slice(0, 50) })
  } catch (e: any) {
    return err(e?.message || 'Failed to infer recurring candidates', 500)
  }
}
