import { NextRequest } from 'next/server'
import { supabaseFromRequest } from '@/lib/supabase-from-request'
import { getRedis } from '@/lib/redis'

// Update a single recommendation (status, body, priority, etc.)
// Body: { status?: 'pending'|'shown'|'completed'|'dismissed'|'snoozed', body?: string|null, priority?: number|null, snooze_until?: string|null }
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  try {
    const db = supabaseFromRequest(req)
    const { data: me } = await db.auth.getUser()
    if (!me.user) return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 })

    const body = await req.json().catch(() => ({})) as any
    const patch: any = {}
    if (typeof body.body !== 'undefined') patch.body = body.body
    if (typeof body.priority !== 'undefined') patch.priority = body.priority
    if (typeof body.status !== 'undefined') {
      // Map UI → DB enums
      const ui = String(body.status)
      const mapped = ui === 'completed' ? 'accepted' : ui === 'snoozed' ? 'expired' : ui
      patch.status = mapped
      if (ui === 'completed' || mapped === 'accepted') patch.completed_at = new Date().toISOString()
      else patch.completed_at = null
    }
    if (typeof body.snooze_until !== 'undefined') patch.snooze_until = body.snooze_until

    const { data, error } = await db
      .from('recommendations')
      .update(patch)
      .eq('id', id)
      .eq('user_id', me.user.id)
      .select('*')
      .single()

    if (error) return new Response(JSON.stringify({ error: error.message }), { status: 400 })

    // If marking completed (mapped to 'accepted'), auto-resolve linked signal
    try {
      const isCompleted = patch.status === 'accepted'
      if (isCompleted && (data as any)?.signal_id) {
        await db
          .from('signals')
          .update({ status: 'resolved' })
          .eq('id', (data as any).signal_id)
          .eq('user_id', me.user.id)
      }
    } catch {}

    // Invalidate cached feeds (recs + signals + metrics)
    try {
      const redis = getRedis()
      if (redis) {
        await Promise.allSettled([
          redis.del(`recs:feed:${me.user.id}`),
          redis.del(`signals:feed:${me.user.id}`),
          redis.del(`metrics:progress:${me.user.id}`),
          redis.del(`metrics:progress:v2:${me.user.id}`)
        ])
      }
    } catch {}

    return new Response(JSON.stringify({ ok: true, data }), { status: 200 })
  } catch (e: any) {
    return new Response(JSON.stringify({ error: e?.message || 'Bad Request' }), { status: 400 })
  }
}
