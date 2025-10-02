import { NextRequest, NextResponse } from 'next/server'
import { supabaseFromRequest } from '@/lib/supabase-from-request'
import { getRedis } from '@/lib/redis'

function toUi(rec: any) {
  if (!rec) return rec
  return {
    id: rec.id,
    user_id: rec.user_id,
    name: rec.name ?? null,
    type: rec.type ?? rec.direction ?? 'expense',
    amount: Number(rec.amount_estimate ?? rec.amount ?? 0),
    cadence: rec.cadence,
    next_due_at: rec.next_due_date ?? rec.next_due_at ?? null,
  }
}

async function invalidate(userId: string) {
  try {
    const redis = getRedis()
    if (!redis) return
    await Promise.allSettled([
      redis.del(`recurring:list:${userId}`),
      redis.del(`metrics:progress:${userId}`),
      redis.del(`metrics:progress:v2:${userId}`),
      redis.del(`recs:feed:${userId}`),
      redis.del(`signals:feed:${userId}`),
      redis.del(`strategy:summary:${userId}`),
      redis.del(`strategy:schedule:${userId}`),
    ])
  } catch {}
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  try {
    const db = supabaseFromRequest(req)
    const { data: me } = await db.auth.getUser()
    const userId = me.user?.id
    if (!userId) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 })

    const patch = await req.json().catch(() => ({}))
    const update: any = { updated_at: new Date().toISOString() }
    if ('name' in patch) update.name = patch.name
    if ('type' in patch) { update.type = patch.type; update.direction = patch.type }
    if ('amount' in patch) update.amount_estimate = patch.amount != null ? Number(patch.amount) : null
    if ('cadence' in patch) update.cadence = patch.cadence
    if ('next_due_at' in patch) update.next_due_date = patch.next_due_at

    // Ensure record belongs to user
    const { data: rec, error: loadErr } = await db
      .from('recurring_transactions')
      .select('id, user_id')
      .eq('id', id)
      .eq('user_id', userId)
      .single()
    if (loadErr || !rec) return NextResponse.json({ ok: false, error: loadErr?.message || 'Not found' }, { status: 404 })

    const { data, error } = await db
      .from('recurring_transactions')
      .update(update)
      .eq('id', id)
      .eq('user_id', userId)
      .select('*')
      .single()

    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 400 })

    await invalidate(userId)
    return NextResponse.json({ ok: true, data: toUi(data) })
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: e?.message || 'Update failed' }, { status: 500 })
  }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  try {
    const db = supabaseFromRequest(req)
    const { data: me } = await db.auth.getUser()
    const userId = me.user?.id
    if (!userId) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 })

    // Ensure record belongs to user
    const { data: rec, error: loadErr } = await db
      .from('recurring_transactions')
      .select('id, user_id')
      .eq('id', id)
      .eq('user_id', userId)
      .single()
    if (loadErr || !rec) return NextResponse.json({ ok: false, error: loadErr?.message || 'Not found' }, { status: 404 })

    const { error } = await db
      .from('recurring_transactions')
      .delete()
      .eq('id', id)
      .eq('user_id', userId)

    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 400 })

    await invalidate(userId)
    return new Response(null, { status: 204 })
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: e?.message || 'Delete failed' }, { status: 500 })
  }
}
