import { NextRequest, NextResponse } from 'next/server'
import { supabaseFromRequest } from '@/lib/supabase-from-request'
import { getRedis } from '@/lib/redis'

// GET /api/recommendations/feed
export async function GET(req: NextRequest) {
  try {
    const db = supabaseFromRequest(req)
    const { data: me } = await db.auth.getUser()
    const userId = me.user?.id
    if (!userId) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 })

    const cacheKey = `recs:feed:${userId}`
    const redis = getRedis()
    if (redis) {
      try {
        const cached = await redis.get<string>(cacheKey)
        if (cached) return new Response(cached, { status: 200, headers: { 'Content-Type': 'application/json' } })
      } catch {}
    }

    const { data, error } = await db
      .from('recommendations')
      .select('*')
      .eq('user_id', userId)
      .order('priority', { ascending: false, nullsFirst: true })
      .order('created_at', { ascending: false })

    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 400 })

    const payload = JSON.stringify({ ok: true, data: data || [] })
    if (redis) { try { await redis.set(cacheKey, payload, { ex: 60 }) } catch {} }
    return new Response(payload, { status: 200, headers: { 'Content-Type': 'application/json' } })
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: e?.message || 'Failed to load feed' }, { status: 500 })
  }
}
