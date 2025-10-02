import { NextRequest, NextResponse } from 'next/server'
import { supabaseFromRequest } from '@/lib/supabase-from-request'
import { getStrategyConfig } from '@/lib/strategy/config'
import { getRedis } from '@/lib/redis'

export async function GET(req: NextRequest) {
  try {
    const db = supabaseFromRequest(req)
    const { data: me } = await db.auth.getUser()
    const userId = me?.user?.id
    if (!userId) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 })

    const cfg = await getStrategyConfig(userId)
    return NextResponse.json({ ok: true, data: cfg })
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: e?.message || 'Failed to load strategy config' }, { status: 400 })
  }
}
export async function PATCH(req: NextRequest) {
  try {
    const db = supabaseFromRequest(req)
    const { data: me } = await db.auth.getUser()
    const userId = me?.user?.id
    if (!userId) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 })

    const body = await req.json()
    const payload = {
      user_id: userId,
      routing_prefs: body?.routing_prefs ?? {},
      risk_guardrails: body?.risk_guardrails ?? {},
      vehicle_prefs: body?.vehicle_prefs ?? {},
      updated_at: new Date().toISOString(),
    }

    const { error } = await db.from('strategy_config' as any)
      .upsert(payload, { onConflict: 'user_id' })
    if (error) throw new Error(error.message)

    try {
      const redis = getRedis()
      if (redis) {
        await Promise.all([
          redis.del(`strategy:config:${userId}`),
          redis.del(`strategy:summary:${userId}`),
          redis.del(`strategy:schedule:${userId}`),
          redis.del(`metrics:progress:${userId}`),
        ])
      }
    } catch {}

    return NextResponse.json({ ok: true })
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: e?.message || 'Failed to save strategy' }, { status: 400 })
  }
}
