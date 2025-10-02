import { CreateAssetSchema } from "../../../lib/schemas/assets"
import { NextRequest } from 'next/server'
import { supabaseFromRequest } from '@/lib/supabase-from-request'
import { getRedis } from '@/lib/redis'
import { generateRecommendations } from '@/lib/recommendations/engine'
import { z } from 'zod'



function ok(data: any, status = 200) { return new Response(JSON.stringify({ data }), { status }) }
function err(message: string, status = 400) { return new Response(JSON.stringify({ error: message }), { status }) }

export async function GET(req: NextRequest) {
  const db = supabaseFromRequest(req)
  // Optionally serve from cache when listing all assets for a user
  const { data: me } = await db.auth.getUser()
  const userId = me.user?.id
  if (userId) {
    const cacheKey = `assets:list:${userId}`
    const redis = getRedis()
    if (redis) {
      try { const cached = await redis.get<string>(cacheKey); if (cached) return new Response(cached, { status: 200, headers: { 'Content-Type': 'application/json' } }) } catch {}
    }
    const { data, error } = await db.from('assets').select('*').order('created_at', { ascending: false })
    if (error) return err(error.message, 500)
    const redis2 = getRedis(); if (redis2) { try { await redis2.set(cacheKey, JSON.stringify({ data }), { ex: 60 }) } catch {} }
    return ok(data)
  }
  const { data, error } = await db.from('assets').select('*').order('created_at', { ascending: false })
  if (error) return err(error.message, 500)
  return ok(data)
}

export async function POST(req: NextRequest) {
  try {
    const raw = await req.json()
    const parsed = CreateAssetSchema.safeParse(raw)
    if (!parsed.success) return err(parsed.error.flatten().formErrors.join('; ') || 'Validation failed', 400)

    const db = supabaseFromRequest(req)
    const { data: me } = await db.auth.getUser()
    if (!me.user) return err('Unauthorized', 401)
    const now = new Date().toISOString()
    // Coerce/clean payload to match DB columns and types
    const payload: any = {
      ...parsed.data,
      user_id: me.user.id,
      created_at: now,
      updated_at: now,
    }
    // Remove fields not present in assets table
    if ('source' in payload) delete payload.source
    if ('account_id' in payload) delete payload.account_id
    // Ensure required text column
    if (!payload.type) payload.type = 'other'
    const { data, error } = await db.from('assets').insert(payload as any).select('*').single()
    if (error) return err(error.message, 400)

    try {
      const redis = getRedis()
      if (redis) {
        await Promise.allSettled([
          redis.del(`assets:list:${me.user.id}`),
          redis.del(`recs:feed:${me.user.id}`),
          redis.del(`signals:feed:${me.user.id}`),
          redis.del(`metrics:progress:${me.user.id}`),
          redis.del(`metrics:progress:v2:${me.user.id}`),
          redis.del(`strategy:summary:${me.user.id}`),
          redis.del(`strategy:schedule:${me.user.id}`),
        ])
      }
      await generateRecommendations(me.user.id)
    } catch {}

    return ok(data, 201)
  } catch (e: any) {
    return err(e?.message || 'Bad Request', 400)
  }
}
