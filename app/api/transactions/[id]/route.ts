import { NextRequest, NextResponse } from 'next/server'
import { supabaseFromRequest } from '@/lib/supabase-from-request'
import { getRedis } from '@/lib/redis'

async function invalidate(userId: string) {
  try {
    const redis = getRedis()
    if (!redis) return
    await Promise.all([
      redis.del(`strategy:summary:${userId}`),
      redis.del(`strategy:schedule:${userId}`),
      redis.del(`metrics:progress:${userId}`),
      redis.del(`recs:feed:${userId}`),
    ])
  } catch {}
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const db = supabaseFromRequest(req)
    const { data: me } = await db.auth.getUser()
    const userId = me?.user?.id
    if (!userId) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 })

    const { id } = await params
    const { data: txRaw, error: txErr } = await db.from('transactions' as any).select('id,user_id,source').eq('id', id).maybeSingle()
    if (txErr) throw new Error(txErr.message)
    const tx = txRaw as { id: string; user_id: string; source: string } | null
    if (!tx || tx.user_id !== userId) return NextResponse.json({ ok: false, error: 'Not found' }, { status: 404 })
    if (tx.source === 'plaid') return NextResponse.json({ ok: false, error: 'Plaid transactions are read-only' }, { status: 400 })

    const body = await req.json().catch(() => ({}))
    const patch: any = {}
    if (body.amount != null) patch.amount = Number(body.amount)
    if ('description' in body) patch.description = body.description ?? null
    if ('category' in body) patch.category = body.category ?? null
    if ('occurred_at' in body) patch.occurred_at = body.occurred_at ? new Date(body.occurred_at).toISOString() : null
    if ('pending' in body) patch.pending = Boolean(body.pending)

    const { data, error } = await db.from('transactions' as any).update(patch).eq('id', id).select('*').single()
    if (error) throw new Error(error.message)

    await invalidate(userId)
    return NextResponse.json({ ok: true, data })
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: e?.message || 'Failed to update transaction' }, { status: 400 })
  }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const db = supabaseFromRequest(req)
    const { data: me } = await db.auth.getUser()
    const userId = me?.user?.id
    if (!userId) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 })

    const { id } = await params
    const { data: txRaw, error: txErr } = await db.from('transactions' as any).select('id,user_id,source').eq('id', id).maybeSingle()
    if (txErr) throw new Error(txErr.message)
    const tx = txRaw as { id: string; user_id: string; source: string } | null
    if (!tx || tx.user_id !== userId) return NextResponse.json({ ok: false, error: 'Not found' }, { status: 404 })
    if (tx.source === 'plaid') return NextResponse.json({ ok: false, error: 'Plaid transactions are read-only' }, { status: 400 })

    const { error } = await db.from('transactions' as any).delete().eq('id', id)
    if (error) throw new Error(error.message)

    await invalidate(userId)
    return NextResponse.json({ ok: true })
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: e?.message || 'Failed to delete transaction' }, { status: 400 })
  }
}
