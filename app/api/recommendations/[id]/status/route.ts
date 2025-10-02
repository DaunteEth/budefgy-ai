import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdminTyped } from '@/lib/db'
import { getRedis } from '@/lib/redis'

export async function PATCH(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params
    if (!id) return NextResponse.json({ error: 'Missing id' }, { status: 400 })

    const body = await req.json().catch(() => ({}))
    const ui = String(body.status || '')
    const status = (ui === 'completed' ? 'accepted' : ui === 'snoozed' ? 'expired' : ui) as 'shown' | 'accepted' | 'dismissed' | 'expired' | 'pending'
    const engagement = body.engagement ?? null
    const sb = supabaseAdminTyped()

    const { data, error } = await sb
      .from('recommendations')
      .update({ status, engagement })
      .eq('id', id)
      .select('user_id')
      .single()
    if (error) throw error

    // Invalidate caches for this user
    try {
      const uid = (data as any)?.user_id
      if (uid) {
        const redis = getRedis()
        if (redis) {
          await Promise.allSettled([
            redis.del(`recs:feed:${uid}`),
            redis.del(`signals:feed:${uid}`),
            redis.del(`metrics:progress:${uid}`)
          ])
        }
      }
    } catch {}

    return NextResponse.json({ ok: true })
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: e?.message || 'Failed' }, { status: 500 })
  }
}
