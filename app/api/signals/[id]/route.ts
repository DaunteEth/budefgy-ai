import { NextRequest } from 'next/server'
import { supabaseFromRequest } from '@/lib/supabase-from-request'
import { getRedis } from '@/lib/redis'

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  try {
    const body = await req.json()
    const patch: Record<string, any> = {}
    if (typeof body?.status === 'string') patch.status = body.status
    if (body?.expires_at !== undefined) patch.expires_at = body.expires_at
    if (Object.keys(patch).length === 0) {
      return new Response(JSON.stringify({ ok: false, error: 'No updatable fields' }), { status: 400 })
    }

    const db = supabaseFromRequest(req)
    const { data: me } = await db.auth.getUser()
    if (!me.user) return new Response(JSON.stringify({ ok: false, error: 'Unauthorized' }), { status: 401 })

    const { data, error } = await db
      .from('signals')
      .update(patch)
      .eq('id', id)
      .select('*')
      .single()

    if (error) return new Response(JSON.stringify({ ok: false, error: error.message }), { status: 400 })

    // Invalidate caches for this user
    try {
      const uid = data.user_id || me.user.id
      const redis = getRedis()
      if (redis) {
        await Promise.allSettled([
          redis.del(`signals:feed:${uid}`),
          redis.del(`recs:feed:${uid}`),
          redis.del(`metrics:progress:${uid}`),
          redis.del(`metrics:progress:v2:${uid}`)
        ])
      }
    } catch {}

    return new Response(JSON.stringify({ ok: true, data }), { status: 200 })
  } catch (e: any) {
    return new Response(JSON.stringify({ ok: false, error: e?.message || 'Bad Request' }), { status: 400 })
  }
}
