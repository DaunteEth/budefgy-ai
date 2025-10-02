import { NextRequest, NextResponse } from 'next/server'
import { getRedis } from '@/lib/redis'
import { supabaseFromRequest } from '@/lib/supabase-from-request'
import { generateRecommendations } from '@/lib/recommendations/engine'
import { PatchDebtSchema as PatchSchema } from '../../../../lib/schemas/debts'

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const db = supabaseFromRequest(req)
  const { data, error } = await db.from('debts').select('*').eq('id', id).single()
  if (error) return NextResponse.json({ error: error.message }, { status: 404 })
  return NextResponse.json({ data })
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  try {
    const payload = await req.json()
    const parsed = PatchSchema.safeParse(payload)
    if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 })

    const db = supabaseFromRequest(req)
    const { data, error } = await db.from('debts').update(parsed.data).eq('id', id).select('*').single()
    if (error) return NextResponse.json({ error: error.message }, { status: 400 })

    const redis = getRedis()
    if (redis && data?.user_id) {
      try { await Promise.allSettled([
        redis.del(`debts:list:${data.user_id}`),
        redis.del(`recs:feed:${data.user_id}`),
        redis.del(`signals:feed:${data.user_id}`),
        redis.del(`metrics:progress:${data.user_id}`),
        redis.del(`metrics:progress:v2:${data.user_id}`),
        redis.del(`strategy:summary:${data.user_id}`),
        redis.del(`strategy:schedule:${data.user_id}`),
      ]) } catch {}
    }
    try { if (data?.user_id) await generateRecommendations(data.user_id) } catch {}

    return NextResponse.json({ data })
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || 'Bad Request' }, { status: 400 })
  }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const db = supabaseFromRequest(req)
  const { data, error } = await db.from('debts').delete().eq('id', id).select('user_id').single()
  if (error) return NextResponse.json({ error: error.message }, { status: 400 })

  const redis = getRedis()
  if (redis && data?.user_id) { try { await Promise.allSettled([
    redis.del(`debts:list:${data.user_id}`),
    redis.del(`recs:feed:${data.user_id}`),
    redis.del(`signals:feed:${data.user_id}`),
    redis.del(`metrics:progress:${data.user_id}`),
    redis.del(`metrics:progress:v2:${data.user_id}`),
    redis.del(`strategy:summary:${data.user_id}`),
    redis.del(`strategy:schedule:${data.user_id}`),
  ]) } catch {} }
  try { if (data?.user_id) await generateRecommendations(data.user_id) } catch {}
  return new Response(null, { status: 204 })
}
