import { CreateDebtSchema } from "../../../lib/schemas/debts"
import { NextRequest } from 'next/server'
import { getRedis } from '@/lib/redis'
import { z } from 'zod'
import { supabaseFromRequest } from '@/lib/supabase-from-request'
import { generateRecommendations } from '@/lib/recommendations/engine'

// moved to lib/schemas/debts
// schema export removed to satisfy Next route constraints

function ok(data: any, status = 200) { return new Response(JSON.stringify({ data }), { status }) }
function err(message: string, status = 400) { return new Response(JSON.stringify({ error: message }), { status }) }

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url)
  const q = searchParams.get('q') || undefined

  const db = supabaseFromRequest(req)
  // RLS will scope rows by auth.uid(); we still cache per-user if session present
  const { data: me } = await db.auth.getUser()
  const userId = me.user?.id

  if (userId && !q) {
    const cacheKey = `debts:list:${userId}`
    const redis = getRedis()
    if (redis) {
      try {
        const cached = await redis.get(cacheKey)
        if (cached) return ok(cached)
      } catch {}
    }
    const { data, error } = await db
      .from('debts')
      .select('*')
      .order('created_at', { ascending: false })
    if (error) return err(error.message, 500)
    if (redis) { try { await redis.set(cacheKey, data, { ex: 60 }) } catch {} }
    return ok(data)
  }

  const { data, error } = await db
    .from('debts')
    .select('*')
    .order('created_at', { ascending: false })
  if (error) return err(error.message, 500)
  const filtered = q ? data.filter(d => (d.name || '').toLowerCase().includes(q.toLowerCase())) : data
  return ok(filtered)
}

export async function POST(req: NextRequest) {
  try {
    const payload = await req.json()
    const body = CreateDebtSchema.parse(payload)
    const db = supabaseFromRequest(req)
    const { data: me, error: authErr } = await db.auth.getUser()
    if (authErr || !me.user) return err('Unauthorized', 401)
    const user_id = me.user.id
    const now = new Date().toISOString()
    const { data, error } = await db
      .from('debts')
      .insert({ ...body, user_id, updated_at: now })
      .select('*')
      .single()
    if (error) return err(error.message, 400)

    // Invalidate list cache and regenerate recommendations
    const redis = getRedis()
    try {
      if (redis) await Promise.allSettled([
        redis.del(`debts:list:${user_id}`),
        redis.del(`recs:feed:${user_id}`),
        redis.del(`signals:feed:${user_id}`),
        redis.del(`metrics:progress:${user_id}`),
        redis.del(`metrics:progress:v2:${user_id}`),
        redis.del(`strategy:summary:${user_id}`),
        redis.del(`strategy:schedule:${user_id}`),
      ])
      await generateRecommendations(user_id)
    } catch {}

    return ok(data, 201)
  } catch (e: any) {
    const msg = e?.issues ? e.issues.map((i: any) => i.message).join('; ') : (e?.message || 'Bad Request')
    return err(msg, 400)
  }
}
