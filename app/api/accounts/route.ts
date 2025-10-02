import { NextRequest } from 'next/server'
import { supabaseFromRequest } from '@/lib/supabase-from-request'
import { generateRecommendations } from '@/lib/recommendations/engine'
import { getRedis } from '@/lib/redis'
import { z } from 'zod'
import { CreateAccountSchema } from '../../../lib/schemas/accounts'

const AllowedClass = z.enum(['depository','investment','credit','loan','debt','cash','other'])

function ok(data: any, status = 200) { return new Response(JSON.stringify({ data }), { status }) }
function err(message: string, status = 400) { return new Response(JSON.stringify({ error: message }), { status }) }

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url)
  const cls = searchParams.get('class') || undefined
  const source = searchParams.get('source') || undefined
  const q = searchParams.get('q') || undefined
  const db = supabaseFromRequest(req)
  let sel = db.from('accounts').select('*').order('created_at', { ascending: false })
  if (cls) {
    const allowed = ['depository','investment','credit','loan','debt','cash','other'] as const
    if (allowed.includes(cls as any)) sel = sel.eq('class', cls as (typeof allowed)[number])
  }
  if (source) sel = sel.eq('source', source as any)
  const { data, error } = await sel
  if (error) return err(error.message, 500)
  const filtered = q ? data.filter(a => (a.name || '').toLowerCase().includes(q.toLowerCase())) : data
  return ok(filtered, 200)
}

export async function POST(req: NextRequest) {
  try {
    const raw = await req.json()
    const parsed = CreateAccountSchema.safeParse(raw)
    if (!parsed.success) return err(parsed.error.flatten().formErrors.join('; ') || 'Validation failed', 400)

    const body = parsed.data
    const db = supabaseFromRequest(req)
    const { data: me } = await db.auth.getUser()
    if (!me.user) return err('Unauthorized', 401)

    const now = new Date().toISOString()
    // Coerce nullable numeric fields to undefined to satisfy Postgrest types
    const payload = {
      ...body,
      balance: body.balance ?? undefined,
      available: (body as any).available ?? undefined,
      user_id: me.user.id,
      created_at: now,
      updated_at: now,
    }
    const { data, error } = await db.from('accounts').insert(payload as any).select('*').single()
    if (error) return err(error.message, 400)

    try {
      await generateRecommendations(me.user.id)
      const redis = getRedis()
      if (redis) {
        await Promise.allSettled([
          redis.del(`accounts:list:${me.user.id}`),
          redis.del(`recs:feed:${me.user.id}`),
          redis.del(`signals:feed:${me.user.id}`),
          redis.del(`metrics:progress:${me.user.id}`),
          redis.del(`metrics:progress:v2:${me.user.id}`),
          redis.del(`strategy:summary:${me.user.id}`),
          redis.del(`strategy:schedule:${me.user.id}`),
        ])
      }
    } catch {}

    return ok(data, 201)
  } catch (e: any) {
    return err(e?.message || 'Bad Request', 400)
  }
}
