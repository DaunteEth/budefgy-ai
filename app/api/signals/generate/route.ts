import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/db'
import { getRedis } from '@/lib/redis'

// Heuristic, cycle-aware signal generator
// - Low cash buffer vs 30-day spend
// - High APR debt present
// - Spend anomaly (current month vs trailing 3-month average)
// - Upcoming recurring within 7 days
// - Shortfall risk (upcoming outflows next 14d > available)
export async function POST(req: NextRequest) {
  const sb = supabaseAdmin()
  try {
    const { userId } = await req.json()
    if (!userId) return NextResponse.json({ error: 'Missing userId' }, { status: 400 })

    const now = new Date()
    const isoNow = now.toISOString()

    // 1) Aggregate balances (depository only) for available cash
    const { data: accts, error: acctErr } = await sb
      .from('accounts_view')
      .select('id, class, available, balance, source')
      .eq('user_id', userId)
    if (acctErr) throw acctErr
    const depository = (accts || []).filter(a => a.class === 'depository')
    const totalAvailable = depository.reduce((s, a) => s + (Number(a.available ?? a.balance ?? 0) || 0), 0)

    // 2) Trailing 3-month outflow
    const { data: monthly, error: monthErr } = await sb
      .from('monthly_spend_total')
      .select('month, inflow, outflow')
      .eq('user_id', userId)
      .order('month', { ascending: false })
      .limit(4)
    if (monthErr) throw monthErr
    const trailing3 = (monthly || []).slice(1, 4)
    const avgOutflow = trailing3.length
      ? trailing3.reduce((s, m) => s + Number(m.outflow || 0), 0) / trailing3.length
      : 0
    const dailySpend = avgOutflow / 30
    const bufferDays = dailySpend > 0 ? totalAvailable / dailySpend : 999

    // 3) Debts (high APR)
    const { data: debts, error: debtErr } = await sb
      .from('debts')
      .select('id, name, apr, balance')
      .eq('user_id', userId)
    if (debtErr) throw debtErr
    const highApr = (debts || []).filter(d => Number(d.balance || 0) > 50 && Number(d.apr || 0) >= 0.199)

    // 4) Current month vs trailing avg => anomaly
    const currentMonth = (monthly || [])[0]
    const anomaly = currentMonth && avgOutflow > 0 && Number(currentMonth.outflow || 0) > avgOutflow * 1.3

    // 5) Upcoming recurring within 7 days and 14-day shortfall estimate
    const { data: upcoming, error: upErr } = await sb
      .from('upcoming_recurring')
      .select('name, amount_estimate, direction, next_due_date')
      .eq('user_id', userId)
    if (upErr) throw upErr
    const inDays = (d?: string | null) => d ? Math.ceil((new Date(d).getTime() - now.getTime()) / 86400000) : 9999
    const upcoming7 = (upcoming || []).filter(r => inDays(r.next_due_date) >= 0 && inDays(r.next_due_date) <= 7)
    const upcoming14Outflow = (upcoming || [])
      .filter(r => inDays(r.next_due_date) >= 0 && inDays(r.next_due_date) <= 14)
      .filter(r => r.direction === 'debit')
      .reduce((s, r) => s + Number(r.amount_estimate || 0), 0)
    const shortfallRisk = upcoming14Outflow > totalAvailable

    // De-duplicate: clean active signals created within last day (same kinds)
    const kinds = ['low_cash_buffer','high_apr_debt','spend_anomaly','upcoming_bills','shortfall_risk']
    await sb.from('signals').delete().eq('user_id', userId)
      .in('kind', kinds)
      .gte('created_at', new Date(Date.now() - 24*3600*1000).toISOString())

    const signalsToInsert: any[] = []

    if (bufferDays < 21) {
      signalsToInsert.push({
        user_id: userId,
        kind: 'low_cash_buffer',
        severity: bufferDays < 7 ? 'high' : bufferDays < 14 ? 'medium' : 'low',
        score: Math.min(1, (21 - bufferDays) / 21) * 100,
        status: 'active',
        context: { totalAvailable, avgOutflow, dailySpend, bufferDays },
        time_relevance: { half_life_days: 14 },
        created_at: isoNow,
      })
    }

    if (highApr.length) {
      const top = highApr.sort((a,b) => Number(b.apr) - Number(a.apr))[0]
      signalsToInsert.push({
        user_id: userId,
        kind: 'high_apr_debt',
        severity: Number(top.apr) >= 0.25 ? 'high' : 'medium',
        score: Math.min(100, Number(top.apr) * 400),
        status: 'active',
        context: { count: highApr.length, top },
        time_relevance: { half_life_days: 60 },
        created_at: isoNow,
      })
    }

    if (anomaly && currentMonth) {
      signalsToInsert.push({
        user_id: userId,
        kind: 'spend_anomaly',
        severity: 'medium',
        score: Math.min(100, (Number(currentMonth.outflow || 0) / (avgOutflow || 1)) * 20),
        status: 'active',
        context: { current: currentMonth.outflow, trailing_avg: avgOutflow },
        time_relevance: { half_life_days: 20 },
        created_at: isoNow,
      })
    }

    if (upcoming7.length) {
      const total = upcoming7.reduce((s, r) => s + Number(r.amount_estimate || 0), 0)
      signalsToInsert.push({
        user_id: userId,
        kind: 'upcoming_bills',
        severity: total > (avgOutflow/4 || 1) ? 'medium' : 'low',
        score: Math.min(100, total / ((avgOutflow/4) || 1) * 20),
        status: 'active',
        context: { count: upcoming7.length, total },
        time_relevance: { half_life_days: 10 },
        created_at: isoNow,
      })
    }

    if (shortfallRisk) {
      signalsToInsert.push({
        user_id: userId,
        kind: 'shortfall_risk',
        severity: 'high',
        score: Math.min(100, (upcoming14Outflow - totalAvailable) / (avgOutflow || 1) * 50),
        status: 'active',
        context: { upcoming14Outflow, totalAvailable },
        time_relevance: { half_life_days: 14 },
        created_at: isoNow,
      })
    }

    if (signalsToInsert.length) {
      const { error: insErr } = await sb.from('signals').insert(signalsToInsert)
      if (insErr) throw insErr
    }

    // Invalidate caches for the user
    try {
      const redis = getRedis()
      if (redis) {
        await Promise.allSettled([
          redis.del(`signals:feed:${userId}`),
          redis.del(`recs:feed:${userId}`),
          redis.del(`metrics:progress:${userId}`),
          redis.del(`metrics:progress:v2:${userId}`),
          redis.del(`strategy:summary:${userId}`),
          redis.del(`strategy:schedule:${userId}`),
        ])
      }
    } catch {}

    return NextResponse.json({ ok: true, inserted: signalsToInsert.length, bufferDays, totalAvailable })
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: e?.message || 'Failed' }, { status: 500 })
  }
}
