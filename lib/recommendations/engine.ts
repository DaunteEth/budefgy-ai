import { supabaseAdmin } from '@/lib/supabase'
import { withLock } from '@/lib/redis'
import { getStrategyConfig } from '@/lib/strategy/config'
import { buildFinancialState } from '@/lib/strategy/state'
import { evaluateStrategy } from '@/lib/strategy'
import { forecastAll } from '@/lib/strategy/forecast'
import { buildSchedule } from '@/lib/strategy/scheduler'

export type GenResult = { createdSignals: number; createdRecommendations: number }

function daysFromNow(d: string | null | undefined) {
  if (!d) return null
  const diffMs = new Date(d).getTime() - Date.now()
  return Math.ceil(diffMs / 86400000)
}

async function upsertSignal(params: {
  user_id: string
  kind: string
  entity_type?: string | null
  entity_id?: string | null
  severity?: 'info'|'low'|'medium'|'high'|'critical'
  score?: number
  time_relevance?: any
  context?: any
  expires_at?: string | null
}) {
  const sb = supabaseAdmin()
  const { data, error } = await sb.from('signals').insert({
    user_id: params.user_id,
    kind: params.kind,
    entity_type: params.entity_type ?? null,
    entity_id: params.entity_id ?? null,
    severity: params.severity ?? 'info',
    score: params.score ?? 0,
    time_relevance: params.time_relevance ?? {},
    context: params.context ?? {},
    status: 'open',
    expires_at: params.expires_at ?? null,
  }).select('id').single()
  if (error) throw error
  return data!.id as string
}

async function createRecommendation(params: {
  user_id: string
  signal_id?: string | null
  title: string
  body?: string | null
  action?: string | null
  target_type?: string | null
  target_id?: string | null
  priority?: number
  expires_at?: string | null
  reco_hash?: string | null
}) {
  const sb = supabaseAdmin()
  if (params.reco_hash) {
    // Best-effort dedupe by reco_hash (not unique by schema, so we clear matching first)
    await sb.from('recommendations').delete().eq('user_id', params.user_id).eq('reco_hash', params.reco_hash)
  }
  const { error } = await sb.from('recommendations').insert({
    user_id: params.user_id,
    signal_id: params.signal_id ?? null,
    title: params.title,
    body: params.body ?? null,
    action: params.action ?? null,
    target_type: params.target_type ?? null,
    target_id: params.target_id ?? null,
    priority: params.priority ?? 100,
    status: 'pending',
    expires_at: params.expires_at ?? null,
    reco_hash: params.reco_hash ?? null,
  })
  if (error) throw error
}

export async function generateRecommendations(userId: string): Promise<GenResult> {
  return await withLock(`recs:lock:${userId}`, 30, async () => {
    const sb = supabaseAdmin()
    let signals = 0
    let recs = 0

    // Load strategy configuration with safe defaults
    const cfg = await getStrategyConfig(userId)
    const soonWindow = Math.max(1, Number(cfg?.routing_prefs?.soon_window_days ?? 7))
    const bufferTarget = Math.max(0, Number(cfg?.risk_guardrails?.buffer_target ?? 1000))
    const highAprThreshold = Math.max(0, Number(cfg?.risk_guardrails?.high_apr_threshold ?? 0.15))

    // 0) Evaluate strategy for summary/focus (does not gate other signals)
    let state: any | null = null
    try {
      state = await buildFinancialState(userId)
      const evalRes = evaluateStrategy(state, cfg)
      const top = (evalRes.debtsSorted || []).slice(0, 3)
      const focusList = top.map((d) => `${(d.apr*100).toFixed(1)}% APR • $${d.balance.toFixed(0)}`).join('; ')
      await createRecommendation({
        user_id: userId,
        title: `Strategy: ${evalRes.strategy} — est. monthly minimums $${evalRes.monthlyMinimums.toFixed(2)}`,
        body: top.length ? `Focus order (top): ${focusList}` : null,
        action: 'review_strategy_focus',
        target_type: 'strategy',
        priority: 60,
        reco_hash: 'strategy_summary',
      })
      recs++

      let forecasts: ReturnType<typeof forecastAll> | null = null
      try {
        if (state) forecasts = forecastAll(state, cfg)
      } catch {}

      // Forecast CTA: compare strategies (minimums, avalanche, hybrid)
      if (forecasts) {
        try {
          const tMin = forecasts.minimums.months
          const tAv = forecasts.avalanche.months
          const tHy = forecasts.hybrid.months
          const iMin = forecasts.minimums.totalInterest
          const iAv = forecasts.avalanche.totalInterest
          const iHy = forecasts.hybrid.totalInterest
          const title = `Hybrid debt freedom in ${tHy} mo (Avalanche ${tAv} · Minimums ${tMin})`
          const reserve = forecasts.hybrid.reserve
          const reserveDetails: string[] = []
          if (reserve) {
            reserveDetails.push(`Reserve balance $${Number(reserve.balance || 0).toFixed(2)}`)
            reserveDetails.push(`outstanding $${Number(reserve.borrowedOutstanding || 0).toFixed(2)}`)
            if (reserve.borrowedTotal) reserveDetails.push(`funded $${Number(reserve.borrowedTotal).toFixed(2)}`)
            if (reserve.borrowedPeak) reserveDetails.push(`peak $${Number(reserve.borrowedPeak).toFixed(2)}`)
            reserveDetails.push(`carry cost $${Number(reserve.borrowInterest || 0).toFixed(2)}`)
          }
          const reserveNote = reserveDetails.length ? ` Reserve: ${reserveDetails.join(' · ')}.` : ''
          const body = `Interest paid — Hybrid $${iHy.toFixed(2)}, Avalanche $${iAv.toFixed(2)}, Minimums $${iMin.toFixed(2)}.${reserveNote} Review your strategy to keep the payoff window tight.`
          await createRecommendation({
            user_id: userId,
            title,
            body,
            action: 'review_strategy_forecast',
            target_type: 'strategy',
            priority: 55,
            reco_hash: 'forecast_cta_reserve_v1'
          })
          recs++
        } catch {}
      }

      // Schedule-backed actionable recommendations (date/amount concrete)
      if (forecasts && state) {
        try {
          const sched = buildSchedule(state, cfg, forecasts)
          const now = new Date()
          const seen = new Set<string>()

          const slugify = (value: string | null | undefined) =>
            String(value ?? '')
              .toLowerCase()
              .replace(/[^a-z0-9]+/g, '-')
              .replace(/^-+|-+$/g, '')

          for (const item of sched.items) {
            const when = new Date(item.date)
            if (Number.isNaN(when.getTime())) continue
            // Only create near-future actions (within next cycle window)
            if (when.getTime() < now.getTime() - 24 * 3600 * 1000) continue

            const amt = Number(item.amount || 0)
            const amountLabel = amt.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })
            const title = item.type === 'transfer'
              ? `Move ${amountLabel} to ${item.to}`
              : item.type === 'borrow'
                ? `Borrow ${amountLabel} from ${item.from}`
                : `Pay ${amountLabel} to ${item.to}`
            const body = `${when.toLocaleDateString()} • ${item.note || item.type}`

            const whenKey = when.toISOString().slice(0, 10)
            const hash = [
              'schedule',
              item.type,
              whenKey,
              amt.toFixed(2),
              slugify(item.to),
              slugify(item.from),
            ].join(':')

            if (seen.has(hash)) continue
            seen.add(hash)

            await createRecommendation({
              user_id: userId,
              title,
              body,
              action: item.type === 'payment' ? 'execute_payment' : item.type === 'transfer' ? 'execute_transfer' : 'execute_borrow',
              target_type: 'schedule',
              target_id: null,
              priority: 70,
              expires_at: item.type === 'payment' ? new Date(when.getTime() + 3 * 24 * 3600 * 1000).toISOString() : null,
              reco_hash: hash,
            })
            recs++
          }
        } catch {}
      }
    } catch (e) {
      // Non-fatal; continue with other signals
    }

    // 0b) Reserve-aware routing suggestion (hybrid vehicle) — uses config.vehicle_prefs
    try {
      const activeVehicle = (cfg?.vehicle_prefs as any)?.active_vehicle || 'iul'
      const reserveVehicle = (cfg?.vehicle_prefs as any)?.iul
      if (activeVehicle === 'iul' && reserveVehicle?.enabled) {
        const credit = Number(reserveVehicle.crediting_rate ?? 0)
        const borrow = Number(reserveVehicle.borrow_rate ?? 0)
        const spread = Math.max(0, credit - borrow)
        const spreadMin = Math.max(0, Number(reserveVehicle.spread_min ?? 0.05))
        // Estimate cycle inflow from recurring income entries
        let estMonthlyIncome = 0
        if (state && Array.isArray(state.recurring)) {
          for (const r of state.recurring) {
            const isIncome = String(r.type) === 'income'
            if (!isIncome) continue
            const cad = String(r.cadence || 'monthly').toLowerCase()
            const amt = Number(r.amount || 0)
            // Rough cadence normalization to monthly
            const monthly = cad === 'weekly' ? amt * 4 : cad === 'biweekly' || cad === 'bi-weekly' ? amt * 2 : cad === 'semi_monthly' || cad === 'semimonthly' ? amt * 2 : cad === 'quarterly' ? amt / 3 : cad === 'annual' || cad === 'yearly' ? amt / 12 : amt
            estMonthlyIncome += monthly
          }
        }
        if (spread >= spreadMin && estMonthlyIncome > 0) {
          const estMonthlyNet = estMonthlyIncome * (spread / 12)
          const leverage = Number(reserveVehicle.max_monthly_leverage_ratio ?? 1)
          const borrowMins = !!reserveVehicle.borrow_minimums
          const title = `Reserve surplus opportunity (${(spread*100).toFixed(1)}% spread)`
          const body = `Monthly inflow ≈ $${estMonthlyIncome.toFixed(0)} could net ~$${estMonthlyNet.toFixed(2)}/mo by parking in the reserve at ${(credit*100).toFixed(1)}% and borrowing at ${(borrow*100).toFixed(1)}%. Leverage x${leverage.toFixed(1)}${borrowMins ? ' · minimums financed through reserve' : ''}.`
          const sid = await upsertSignal({
            user_id: userId,
            kind: 'reserve_spread_opportunity',
            entity_type: 'strategy',
            entity_id: null,
            severity: 'info',
            score: 0.55,
            time_relevance: { half_life_days: 30 },
            context: {
              credit,
              borrow,
              spread,
              estMonthlyIncome,
              estMonthlyNet,
              auto_route_income: !!reserveVehicle.auto_route_income,
              leverage,
              borrow_minimums: borrowMins,
            },
          })
          signals++
          await createRecommendation({
            user_id: userId,
            signal_id: sid,
            title,
            body,
            action: reserveVehicle.auto_route_income ? 'keep_reserve_routing_enabled' : 'enable_reserve_routing',
            target_type: 'strategy',
            priority: 45,
            reco_hash: 'reserve_route_income_prompt',
          })
          recs++
        }
      }
    } catch {}


    // 1) Upcoming recurring within configured window
    const { data: upcoming, error: upErr } = await sb
      .from('upcoming_recurring')
      .select('*')
      .eq('user_id', userId)
    if (upErr) throw upErr

    const soon = (upcoming ?? []).filter(r => {
      const d = daysFromNow(r.next_due_date ?? (r as any).next_due_date_estimated)
      return d !== null && d <= soonWindow
    })

    for (const r of soon) {
      const d = daysFromNow(r.next_due_date ?? (r as any).next_due_date_estimated)!
      const halfLife = Math.max(7 - d, 1)
      const signalId = await upsertSignal({
        user_id: userId,
        kind: 'bill_upcoming',
        entity_type: 'recurring',
        entity_id: r.recurring_id ?? null,
        severity: d <= 2 ? 'high' : 'medium',
        score: 0.7,
        time_relevance: { half_life_days: halfLife },
        context: { days_until_due: d, name: r.name, est_amount: r.amount_estimate, soon_window_days: soonWindow }
      })
      signals++
      await createRecommendation({
        user_id: userId,
        signal_id: signalId,
        title: `Upcoming ${r.name ?? 'bill'} due in ${d} day${d === 1 ? '' : 's'}`,
        body: r.amount_estimate ? `Estimated amount: $${Number(r.amount_estimate).toFixed(2)} (window ${soonWindow}d)` : `Window: ${soonWindow} days`,
        action: 'review_and_schedule_payment',
        target_type: 'recurring',
        target_id: r.recurring_id ?? null,
        priority: d <= 2 ? 10 : 25,
        expires_at: r.next_due_date ?? (r as any).next_due_date_estimated ?? null,
        reco_hash: r.recurring_id ? `upcoming_recurring:${r.recurring_id}` : undefined,
      })
      recs++
    }

    // 2) Cash buffer and high APR debt nudges (snapshot + cycles)
    const { data: accounts } = await sb.from('accounts_view').select('id,user_id,balance,available,class,source,metadata')
      .eq('user_id', userId)
    const { data: debts } = await sb.from('debts').select('id,user_id,balance,apr,name')
      .eq('user_id', userId)

    const liquid = (accounts ?? []).filter(a => a.class === 'depository' || a.class === 'cash')
    const liquidAvail = liquid.reduce((s, a) => s + Number(a.available ?? a.balance ?? 0), 0)

    if (liquidAvail < bufferTarget) {
      const deficit = Math.max(0, bufferTarget - liquidAvail)
      const sid = await upsertSignal({
        user_id: userId,
        kind: 'low_cash_buffer',
        entity_type: 'account_group',
        entity_id: null,
        severity: deficit > 300 ? 'high' : 'medium',
        score: 0.6,
        time_relevance: { half_life_days: 14 },
        context: { available: liquidAvail, target: bufferTarget, deficit }
      })
      signals++
      await createRecommendation({
        user_id: userId,
        signal_id: sid,
        title: 'Cash buffer below target',
        body: `Available $${liquidAvail.toFixed(2)} vs target $${bufferTarget.toFixed(2)}. Consider moving inflows to savings this cycle.`,
        action: 'adjust_routing_to_buffer',
        target_type: 'routing',
        priority: 20,
        reco_hash: 'cash_buffer_below_target',
      })
      recs++
    }

    const highApr = (debts ?? []).filter(d => Number(d.apr) >= highAprThreshold).sort((a,b) => Number(b.apr) - Number(a.apr))
    if (highApr.length > 0) {
      const d0 = highApr[0]
      const sid = await upsertSignal({
        user_id: userId,
        kind: 'high_apr_debt',
        entity_type: 'debt',
        entity_id: d0.id,
        severity: 'medium',
        score: 0.5,
        time_relevance: { half_life_days: 21 },
        context: { debt_id: d0.id, apr: d0.apr, balance: d0.balance, name: (d0 as any).name, apr_threshold: highAprThreshold }
      })
      signals++
      await createRecommendation({
        user_id: userId,
        signal_id: sid,
        title: `Prioritize ${d0.apr}% APR debt`,
        body: `Focus extra payments on ${(d0 as any).name ?? 'highest APR account'} to reduce interest drag (threshold ${(highAprThreshold*100).toFixed(1)}%).`,
        action: 'focus_extra_payments',
        target_type: 'debt',
        target_id: d0.id,
        priority: 30,
        reco_hash: `high_apr:${d0.id}`,
      })
      recs++
    }

    // 3) Monthly anomalies
    const { data: monthly } = await sb.from('monthly_spend_total').select('*').eq('user_id', userId).order('month', { ascending: false })
    if ((monthly ?? []).length >= 4) {
      const [m0, ...rest] = monthly!
      const trailing = rest.slice(0, 3)
      const avgOut = trailing.reduce((s, r) => s + Number(r.outflow ?? 0), 0) / trailing.length
      const m0Out = Number(m0.outflow ?? 0)
      if (avgOut > 0 && m0Out > avgOut * 1.25) {
        const sid = await upsertSignal({
          user_id: userId,
          kind: 'spend_anomaly',
          entity_type: 'month',
          entity_id: null,
          severity: 'info',
          score: 0.4,
          time_relevance: { half_life_days: 30 },
          context: { month: m0.month, outflow: m0Out, trailing_avg: avgOut }
        })
        signals++
        await createRecommendation({
          user_id: userId,
          signal_id: sid,
          title: 'Spending higher than usual this month',
          body: `Outflow $${m0Out.toFixed(2)} vs recent average $${avgOut.toFixed(2)}. Review categories and adjust.`,
          action: 'review_spend_categories',
          target_type: 'month',
          priority: 50,
        })
        recs++
      }
    }

    return { createdSignals: signals, createdRecommendations: recs }
  }) as GenResult
}
