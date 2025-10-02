import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/db'

export async function GET(req: NextRequest) {
  try {
    const userId = req.nextUrl.searchParams.get('userId')
    if (!userId) return NextResponse.json({ error: 'Missing userId' }, { status: 400 })

    const sb = supabaseAdmin()

    const [acctsRes, debtsRes, spendRes, sigCountRes, recoCountRes] = await Promise.all([
      sb.from('accounts_view').select('class, balance, available').eq('user_id', userId),
      sb.from('debts').select('id, name, balance, apr').eq('user_id', userId),
      sb
        .from('monthly_spend_total')
        .select('month, inflow, outflow')
        .eq('user_id', userId)
        .order('month', { ascending: false })
        .limit(6),
      sb.from('signals').select('id', { count: 'exact', head: true }).eq('user_id', userId),
      sb.from('recommendations').select('id', { count: 'exact', head: true }).eq('user_id', userId),
    ])

    if (acctsRes.error) throw acctsRes.error
    if (debtsRes.error) throw debtsRes.error
    if (spendRes.error) throw spendRes.error
    if (sigCountRes.error) throw sigCountRes.error
    if (recoCountRes.error) throw recoCountRes.error

    const accounts = acctsRes.data || []
    const debts = debtsRes.data || []
    const spend = spendRes.data || []
    const signalsCount = sigCountRes.count || 0
    const recommendationsCount = recoCountRes.count || 0

    const byClass: Record<string, { balance: number; available: number }> = {}
    for (const a of accounts) {
      const k = a.class as string
      if (!byClass[k]) byClass[k] = { balance: 0, available: 0 }
      byClass[k].balance += Number(a.balance ?? 0)
      byClass[k].available += Number(a.available ?? 0)
    }

    const debtSummary = {
      totalBalance: debts.reduce((s, d) => s + Number(d.balance || 0), 0),
      highestApr: debts.reduce((m, d) => Math.max(m, Number(d.apr || 0)), 0),
      count: debts.length,
    }

    return NextResponse.json({ ok: true, data: { byClass, debts: debtSummary, spend, signalsCount, recommendationsCount } })
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: e?.message || 'Failed' }, { status: 500 })
  }
}
