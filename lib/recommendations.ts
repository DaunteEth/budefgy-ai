import { supabaseAdminTyped } from './db'
import { withLock } from './redis'
import type { Tables } from './types/database'

export type GenerateResult = {
  createdSignals: number
  createdRecommendations: number
  details: Array<{ kind: string; count: number }>
}

function startOfMonth(d = new Date()) {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1))
}

function monthsAgo(n: number) {
  const d = new Date()
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - n, 1))
}

async function upsertSignal(
  user_id: string,
  kind: string,
  entity_type: string | null,
  entity_id: string | null,
  payload: Partial<Tables<'signals'>> & { severity?: string; score?: number; time_relevance?: any; context?: any }
) {
  const sb = supabaseAdminTyped()
  const sinceISO = new Date(Date.now() - 1000 * 60 * 60 * 24 * 30).toISOString()
  let q = sb
    .from('signals')
    .select('id')
    .eq('user_id', user_id)
    .eq('kind', kind)
    .gte('created_at', sinceISO)
    .limit(1)
  if (entity_type === null) q = q.is('entity_type', null)
  else q = q.eq('entity_type', entity_type)
  if (entity_id === null) q = q.is('entity_id', null)
  else q = q.eq('entity_id', entity_id)

  const { data: existing, error: exErr } = await q
  if (exErr) throw exErr

  if (existing && existing.length > 0) {
    const id = (existing[0] as { id: string }).id
    const { error } = await sb.from('signals').update(payload).eq('id', id)
    if (error) throw error
    return id
  } else {
    const { data, error } = await sb
      .from('signals')
      .insert([{ user_id, kind, entity_type, entity_id, ...payload }])
      .select('id')
      .limit(1)
      .single()
    if (error) throw error
    return (data as any).id as string
  }
}

async function createRecommendation(
  user_id: string,
  signal_id: string | null,
  title: string,
  body: string | null,
  priority = 100,
  target?: { type?: string; id?: string }
) {
  const sb = supabaseAdminTyped()
  const { error } = await sb.from('recommendations').insert([
    {
      user_id,
      signal_id,
      title,
      body,
      priority,
      target_type: target?.type ?? null,
      target_id: target?.id ?? null,
      status: 'pending'
    }
  ])
  if (error) throw error
}

export async function generateRecommendationsForUser(user_id: string): Promise<GenerateResult> {
  const summary: GenerateResult = { createdSignals: 0, createdRecommendations: 0, details: [] }

  await withLock(`recs:${user_id}`, 30, async () => {
    const sb = supabaseAdminTyped()
    // 1) Upcoming recurring within 14 days
    const in14 = new Date(Date.now() + 14 * 86400 * 1000)
    const { data: upcoming, error: upErr } = await sb
      .from('upcoming_recurring')
      .select('*')
      .eq('user_id', user_id)
    if (upErr) throw upErr

    const upcomingFiltered = (upcoming || []).filter((r: any) => {
      const dueDate = r.next_due_date || r.next_due_date_estimated
      return dueDate ? new Date(dueDate) <= in14 : false
    })

    let createdUpcoming = 0
    for (const r of upcomingFiltered as any[]) {
      const kind = 'upcoming_recurring_due'
      const signalId = await upsertSignal(user_id, kind, 'recurring_transaction', r.recurring_id, {
        severity: 'medium',
        score: 0.7,
        time_relevance: { half_life_days: 14 },
        context: {
          name: r.name,
          due_date: r.next_due_date || r.next_due_date_estimated,
          amount_estimate: r.amount_estimate,
          cadence: r.cadence
        }
      })
      await createRecommendation(user_id, signalId, `Upcoming ${r.name}`, r.amount_estimate ? `About $${Number(r.amount_estimate).toFixed(2)} due soon` : null, 50, { type: 'recurring_transaction', id: r.recurring_id || undefined })
      summary.createdSignals++
      summary.createdRecommendations++
      createdUpcoming++
    }
    summary.details.push({ kind: 'upcoming_recurring_due', count: createdUpcoming })

    // 2) Low cash buffer vs next 14d obligations
    const { data: depo, error: accErr } = await sb
      .from('accounts')
      .select('id,balance,available,class')
      .eq('user_id', user_id)
      .in('class', ['depository','cash'])
    if (accErr) throw accErr
    const cashAvail = (depo || []).reduce((s: number, a: any) => s + (a.available ?? a.balance ?? 0), 0)
    const next14Sum = upcomingFiltered.reduce((s: number, r: any) => s + (Number(r.amount_estimate ?? 0)), 0)

    if (cashAvail < Math.max(500, next14Sum)) {
      const kind = 'low_cash_buffer'
      const signalId = await upsertSignal(user_id, kind, 'user', user_id, {
        severity: next14Sum > 0 ? 'high' : 'medium',
        score: 0.8,
        time_relevance: { half_life_days: 10 },
        context: { cash_available: cashAvail, next14_due: next14Sum }
      })
      await createRecommendation(user_id, signalId, 'Increase cash buffer', `Available ~$${cashAvail.toFixed(2)} vs ~$${next14Sum.toFixed(2)} due in 14 days. Consider pausing discretionary spend or moving extra income.`, 25)
      summary.createdSignals++
      summary.createdRecommendations++
      summary.details.push({ kind: 'low_cash_buffer', count: 1 })
    }

    // 3) High APR debt focus
    const { data: debts, error: dErr } = await sb
      .from('debts')
      .select('id,name,apr,balance')
      .eq('user_id', user_id)
      .order('apr', { ascending: false })
      .limit(3)
    if (dErr) throw dErr
    let hiCount = 0
    for (const d of (debts || []) as any[]) {
      if ((d.apr ?? 0) >= 0.15 && (d.balance ?? 0) > 0) {
        const kind = 'high_apr_debt_focus'
        const signalId = await upsertSignal(user_id, kind, 'debt', d.id, {
          severity: 'medium',
          score: 0.6 + Math.min(0.3, (d.apr - 0.15) * 1),
          time_relevance: { half_life_days: 30 },
          context: { name: d.name, apr: d.apr, balance: d.balance }
        })
        await createRecommendation(user_id, signalId, `Consider extra toward ${d.name}`, `High APR ${(d.apr*100).toFixed(1)}%. Even a small extra payment reduces interest costs over time.`, 60, { type: 'debt', id: d.id })
        summary.createdSignals++
        summary.createdRecommendations++
        hiCount++
      }
    }
    if (hiCount) summary.details.push({ kind: 'high_apr_debt_focus', count: hiCount })

    // 4) Monthly spend anomaly detection
    const since = monthsAgo(3)
    const { data: monthly, error: mErr } = await sb
      .from('monthly_spend_total')
      .select('*')
      .eq('user_id', user_id)
      .gte('month', startOfMonth(since).toISOString().slice(0,10))
      .order('month', { ascending: true })
    if (mErr) throw mErr

    if ((monthly || []).length >= 3) {
      const last = (monthly as any[])[(monthly as any[]).length - 1]
      const prev = (monthly as any[])[(monthly as any[]).length - 2]
      const base = Math.max(1, Number(prev.outflow || 0))
      const delta = Number(last.outflow || 0) - Number(prev.outflow || 0)
      const change = delta / base
      if (change >= 0.3) {
        const kind = 'spend_anomaly_increase'
        const signalId = await upsertSignal(user_id, kind, 'user', user_id, {
          severity: 'medium',
          score: Math.min(1, 0.5 + change),
          time_relevance: { half_life_days: 20 },
          context: { last_month_outflow: last.outflow, prev_month_outflow: prev.outflow, change }
        })
        await createRecommendation(user_id, signalId, 'Spending up significantly month-over-month', `Outflow up ${(change*100).toFixed(0)}% vs prior month. Consider reviewing categories.`, 70)
        summary.createdSignals++
        summary.createdRecommendations++
        summary.details.push({ kind: 'spend_anomaly_increase', count: 1 })
      }
    }
  })

  return summary
}
