import { NextRequest } from 'next/server'
import { supabaseFromRequest } from '@/lib/supabase-from-request'
import { getRedis } from '@/lib/redis'
import { generateRecommendations } from '@/lib/recommendations/engine'
import { z } from 'zod'

const PatchSchema = z.object({
  name: z.string().min(1).optional(),
  account_id: z.string().nullable().optional(),
  value: z.number().nonnegative().optional(),
  type: z.string().nullable().optional(),
  // Source is set by system; do not allow switching to plaid via patch
  source: z.enum(['plaid','manual','system']).optional(),
  metadata: z.any().optional(),
})

function ok(data: any, status = 200) { return new Response(JSON.stringify({ data }), { status }) }
function err(message: string, status = 400) { return new Response(JSON.stringify({ error: message }), { status }) }

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  try {
    const raw = await req.json()
    const parsed = PatchSchema.safeParse(raw)
    if (!parsed.success) return err(parsed.error.flatten().formErrors.join('; ') || 'Validation failed', 400)

    const db = supabaseFromRequest(req)
    const { data: existing } = await db.from('assets').select('user_id').eq('id', id).single()

    const patch: any = { ...parsed.data, updated_at: new Date().toISOString() }
    // Assets table does not have a `source` column; drop if provided
    if ('source' in patch) delete patch.source

    const { data, error } = await db.from('assets').update(patch).eq('id', id).select('*').single()
    if (error) return err(error.message, 400)

    try {
      const uid = data.user_id || existing?.user_id
      const redis = getRedis()
      if (uid && redis) {
        await Promise.allSettled([
          redis.del(`assets:list:${uid}`),
          redis.del(`recs:feed:${uid}`),
          redis.del(`signals:feed:${uid}`),
          redis.del(`metrics:progress:${uid}`),
          redis.del(`metrics:progress:v2:${uid}`),
          redis.del(`strategy:summary:${uid}`),
          redis.del(`strategy:schedule:${uid}`),
        ])
      }
      if (uid) await generateRecommendations(uid)
    } catch {}

    return ok(data, 200)
  } catch (e: any) {
    return err(e?.message || 'Bad Request', 400)
  }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const db = supabaseFromRequest(req)
  const { data: existing } = await db.from('assets').select('user_id').eq('id', id).single()
  const { error } = await db.from('assets').delete().eq('id', id)
  if (error) return err(error.message, 400)

  try {
    const uid = existing?.user_id
    const redis = getRedis()
    if (uid && redis) {
      await Promise.allSettled([
        redis.del(`assets:list:${uid}`),
        redis.del(`recs:feed:${uid}`),
        redis.del(`signals:feed:${uid}`),
        redis.del(`metrics:progress:${uid}`),
        redis.del(`metrics:progress:v2:${uid}`),
        redis.del(`strategy:summary:${uid}`),
        redis.del(`strategy:schedule:${uid}`),
      ])
    }
    if (uid) await generateRecommendations(uid)
  } catch {}

  return new Response(null, { status: 204 })
}
