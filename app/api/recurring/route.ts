import { NextRequest, NextResponse } from 'next/server'
import { supabaseFromRequest } from '@/lib/supabase-from-request'
import { getRedis } from '@/lib/redis'
import { generateRecommendations } from '@/lib/recommendations/engine'
import type { Database } from '@/lib/supabase/types'

const CACHE_TTL = 60

type RecurringRow = Database['public']['Tables']['recurring_transactions']['Row']

function toUi(rec: RecurringRow | null | undefined) {
  if (!rec) return rec
  const direction = String(rec.direction ?? '').toLowerCase()
  const type = direction === 'credit' || direction === 'refund' || direction === 'interest' || direction === 'dividend'
    ? 'income'
    : 'expense'
  return {
    id: rec.id,
    user_id: rec.user_id,
    name: rec.name ?? null,
    type,
    amount: Number(rec.amount_estimate ?? (rec as any).amount ?? 0),
    cadence: rec.cadence,
    next_due_at: rec.next_due_date ?? null,
  }
}

export async function GET(req: NextRequest) {
  try {
    const db = supabaseFromRequest(req)
    const { data: me } = await db.auth.getUser()
    const userId = me.user?.id
    if (!userId) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 })

    const redis = getRedis()
    const cacheKey = `recurring:list:${userId}`
    if (redis) {
      try {
        const cached = await redis.get<string>(cacheKey)
        if (cached) return new Response(cached, { status: 200, headers: { 'Content-Type': 'application/json' } })
      } catch {}
    }

    const { data, error } = await db
      .from('recurring_transactions')
      .select('*')
      .eq('user_id', userId)
      .order('next_due_date', { ascending: true, nullsFirst: false })

    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 400 })

    const list = (data || []).map(toUi)
    const payload = JSON.stringify({ ok: true, data: list })
    if (redis) { try { await redis.set(cacheKey, payload, { ex: CACHE_TTL }) } catch {} }
    return new Response(payload, { status: 200, headers: { 'Content-Type': 'application/json' } })
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: e?.message || 'Failed to load recurring' }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const db = supabaseFromRequest(req)
    const { data: me } = await db.auth.getUser()
    const userId = me.user?.id
    if (!userId) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 })

    const body = await req.json().catch(() => ({}))

    type RecurringInsert = Database['public']['Tables']['recurring_transactions']['Insert']

    const direction = body.type === 'income' ? 'credit'
      : body.type === 'refund' ? 'refund'
      : 'debit'

    const insert: RecurringInsert = {
      user_id: userId,
      name: body.name ?? null,
      direction,
      amount_estimate: body.amount != null ? Number(body.amount) : null,
      cadence: body.cadence ?? 'monthly',
      next_due_date: body.next_due_at ?? null,
    }

    const { data, error } = await db
      .from('recurring_transactions')
      .insert(insert)
      .select('*')
      .single()

    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 400 })

    // Invalidate caches and regenerate recommendations/metrics
    try {
      const redis = getRedis()
      if (redis) {
        await Promise.allSettled([
          redis.del(`recurring:list:${userId}`),
          redis.del(`recs:feed:${userId}`),
          redis.del(`signals:feed:${userId}`),
          redis.del(`metrics:progress:${userId}`),
          redis.del(`metrics:progress:v2:${userId}`),
          redis.del(`strategy:summary:${userId}`),
          redis.del(`strategy:schedule:${userId}`),
        ])
      }
      await generateRecommendations(userId)
    } catch {}

    return NextResponse.json({ ok: true, data: toUi(data) })
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: e?.message || 'Failed to create recurring' }, { status: 500 })
  }
}
