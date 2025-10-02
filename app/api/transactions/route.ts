import { NextRequest, NextResponse } from 'next/server'
import { supabaseFromRequest } from '@/lib/supabase-from-request'
import { getRedis } from '@/lib/redis'

export async function GET(req: NextRequest) {
  try {
    const db = supabaseFromRequest(req)
    const { data: me } = await db.auth.getUser()
    const userId = me?.user?.id
    if (!userId) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 })

    const { searchParams } = new URL(req.url)
    const q = searchParams.get('q')?.trim() || ''
    const source = searchParams.get('source') || null // 'manual' | 'plaid' | null
    const limit = Math.min(200, Math.max(1, Number(searchParams.get('limit') || 50)))

    let query = db.from('transactions' as any)
      .select('id,user_id,account_id,amount,description,category,source,occurred_at,pending')
      .eq('user_id', userId)
      .order('occurred_at', { ascending: false })
      .limit(limit)

    if (source) query = query.eq('source', source)
    if (q) query = query.ilike('description', `%${q}%`)

    const { data, error } = await query
    if (error) throw new Error(error.message)

    return NextResponse.json({ ok: true, data })
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: e?.message || 'Failed to load transactions' }, { status: 400 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const db = supabaseFromRequest(req)
    const { data: me } = await db.auth.getUser()
    const userId = me?.user?.id
    if (!userId) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 })

    const body = await req.json().catch(() => ({}))
    const payload = {
      user_id: userId,
      account_id: String(body.account_id || ''),
      amount: Number(body.amount || 0),
      description: body.description ?? null,
      category: body.category ?? null,
      occurred_at: body.occurred_at ? new Date(body.occurred_at).toISOString() : new Date().toISOString(),
      pending: Boolean(body.pending ?? false),
      source: 'manual' as const,
    }
    if (!payload.account_id) throw new Error('account_id required')
    // Ensure account belongs to user and is manual
    const { data: accRaw, error: accErr } = await db.from('accounts' as any).select('id, user_id, source').eq('id', payload.account_id).maybeSingle()
    if (accErr) throw new Error(accErr.message)
    const acc = accRaw as { id: string; user_id: string; source: string } | null
    if (!acc || acc.user_id !== userId) throw new Error('Invalid account')
    if (acc.source === 'plaid') throw new Error('Plaid-synced accounts are read-only')

    const { data, error } = await db.from('transactions' as any).insert(payload).select('*').single()
    if (error) throw new Error(error.message)

    try {
      const redis = getRedis()
      if (redis) {
        await Promise.all([
          redis.del(`strategy:summary:${userId}`),
          redis.del(`strategy:schedule:${userId}`),
          redis.del(`metrics:progress:${userId}`),
          redis.del(`recs:feed:${userId}`),
        ])
      }
    } catch {}

    return NextResponse.json({ ok: true, data })
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: e?.message || 'Failed to create transaction' }, { status: 400 })
  }
}
