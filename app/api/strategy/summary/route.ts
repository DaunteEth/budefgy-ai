import { NextRequest, NextResponse } from 'next/server'
import { supabaseFromRequest } from '@/lib/supabase-from-request'
import { getRedis } from '@/lib/redis'
import { buildFinancialState } from '@/lib/strategy/state'
import { forecastAll } from '@/lib/strategy/forecast'
import { mergeStrategyConfig } from '@/lib/strategy/config'

export async function GET(req: NextRequest) {
  try {
    const db = supabaseFromRequest(req)
    const { data: me } = await db.auth.getUser()
    const userId = me?.user?.id
    if (!userId) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 })

    const redis = getRedis()
    const cacheKey = `strategy:summary:${userId}`
    if (redis) {
      try {
        const cached = await redis.get<string>(cacheKey)
        if (cached) return NextResponse.json({ ok: true, data: JSON.parse(cached) })
      } catch {}
    }

    // Load config using existing helper for merges/defaults via API call to keep logic central would be ideal,
    // but here we only need financial state + default handling occurs inside forecast path.
    const state = await buildFinancialState(userId)

    const { data: cfgRow, error: cfgError } = await db
      .from('strategy_config')
      .select('routing_prefs,risk_guardrails,vehicle_prefs')
      .eq('user_id', userId)
      .maybeSingle()
    if (cfgError && cfgError.code !== 'PGRST116') {
      throw new Error(cfgError.message)
    }
    const cfg = mergeStrategyConfig(cfgRow as any)

    const summary = forecastAll(state, cfg)

    if (redis) {
      try { await redis.set(cacheKey, JSON.stringify(summary), { ex: 300 }) } catch {}
    }
    return NextResponse.json({ ok: true, data: summary })
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: e?.message || 'Failed to load strategy summary' }, { status: 400 })
  }
}
