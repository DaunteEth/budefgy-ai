import { NextRequest } from 'next/server'
import { supabaseFromRequest } from '@/lib/supabase-from-request'
import { getRedis } from '@/lib/redis'
import { generateRecommendations } from '@/lib/recommendations/engine'
import { z } from 'zod'

const PatchSchema = z.object({
  name: z.string().min(1).optional(),
  class: z.enum(['depository','investment','credit','loan','debt','cash','other']).optional(),
  currency: z.string().min(1).optional(),
  balance: z.number().nullable().optional(),
  available: z.number().nullable().optional(),
  institution: z.string().nullable().optional(),
  is_closed: z.boolean().optional(),
  // Disallow setting source to plaid via patch; we'll ignore if provided
  source: z.enum(['plaid','manual','system']).optional(),
  external_id: z.string().nullable().optional(),
  metadata: z.any().optional(),
})

function json(data: any, status = 200) { return new Response(JSON.stringify(data), { status }) }

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  try {
    const raw = await req.json()
    const parsed = PatchSchema.safeParse(raw)
    if (!parsed.success) {
      return json({ error: parsed.error.flatten() }, 400)
    }

    const db = supabaseFromRequest(req)
    const { data: me } = await db.auth.getUser()
    if (!me.user) return json({ error: 'Unauthorized' }, 401)

    // Restrict destructive changes for Plaid-sourced accounts
    const { data: existing } = await db.from('accounts').select('source, user_id').eq('id', id).single()
    const patch: any = { ...parsed.data, updated_at: new Date().toISOString() }

    if (existing?.source === 'plaid') {
      // For Plaid accounts, allow only name, institution (notes), is_closed; block class/currency/balance/available/source/external_id
      delete patch.class
      delete patch.currency
      delete patch.balance
      delete patch.available
      delete patch.source
      delete patch.external_id
    } else {
      // Even for manual/system, never allow changing to source='plaid' through patch
      if (patch.source === 'plaid') delete patch.source
    }

    const { data, error } = await db.from('accounts').update(patch).eq('id', id).select('*').single()
    if (error) return json({ error: error.message }, 400)

    try {
      const uid = data.user_id || me.user.id
      const redis = getRedis()
      if (redis) {
        await Promise.allSettled([
          redis.del(`accounts:list:${uid}`),
          redis.del(`recs:feed:${uid}`),
          redis.del(`signals:feed:${uid}`),
          redis.del(`metrics:progress:${uid}`),
          redis.del(`metrics:progress:v2:${uid}`),
          redis.del(`strategy:summary:${uid}`),
          redis.del(`strategy:summary:${uid}`),
          redis.del(`strategy:schedule:${uid}`),
        ])
      }
      await generateRecommendations(uid)
    } catch {}

    return json({ data }, 200)
  } catch (e: any) {
    return json({ error: e?.message || 'Bad Request' }, 400)
  }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const db = supabaseFromRequest(req)
  const { data: me } = await db.auth.getUser()
  if (!me.user) return json({ error: 'Unauthorized' }, 401)

  const { data: existing } = await db.from('accounts').select('user_id, source').eq('id', id).single()
  // Prevent deleting Plaid accounts directly; let sync close or hide them
  if (existing?.source === 'plaid') {
    return json({ error: 'Cannot delete Plaid accounts. Disconnect item in Plaid or mark account closed.' }, 400)
  }

  const { error } = await db.from('accounts').delete().eq('id', id)
  if (error) return json({ error: error.message }, 400)

  try {
    const uid = existing?.user_id || me.user.id
    const redis = getRedis()
    if (redis) {
      await Promise.allSettled([
        redis.del(`accounts:list:${uid}`),
        redis.del(`recs:feed:${uid}`),
        redis.del(`signals:feed:${uid}`),
        redis.del(`metrics:progress:${uid}`),
        redis.del(`metrics:progress:v2:${uid}`),
      ])
    }
    await generateRecommendations(uid)
  } catch {}

  return new Response(null, { status: 204 })
}
