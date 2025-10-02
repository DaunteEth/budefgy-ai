import { NextRequest } from 'next/server'
import { supabaseFromRequest } from '@/lib/supabase-from-request'
import { supabaseAdmin } from '@/lib/supabase'
import { plaidHttp } from '@/lib/plaid/client'
import { getRedis } from '@/lib/redis'

export async function POST(req: NextRequest) {
  try {
    const dbUser = supabaseFromRequest(req)
    const { data: me } = await dbUser.auth.getUser()
    if (!me.user) return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 })
    const { public_token } = await req.json()
    if (!public_token) return new Response(JSON.stringify({ error: 'Missing public_token' }), { status: 400 })

    const exchanged = await plaidHttp.itemPublicTokenExchange({ public_token })
    const access_token: string = exchanged.access_token
    const item_id: string = exchanged.item_id

    // Persist plaid_items
    const admin = supabaseAdmin()
    const now = new Date().toISOString()
    const { error: upErr } = await admin
      .from('plaid_items' as any)
      .upsert({ user_id: me.user.id, item_id, access_token, cursor: null, created_at: now, updated_at: now }, { onConflict: 'item_id' })
    if (upErr) return new Response(JSON.stringify({ error: upErr.message }), { status: 500 })

    // Fetch accounts and upsert into accounts table
    const accs = await plaidHttp.accountsGet({ access_token })
    const rows = (accs.accounts || []).map((a: any) => {
      const cls = mapPlaidTypeToClass(a.type, a.subtype)
      return {
        user_id: me.user.id,
        external_id: a.account_id,
        name: a.name || a.official_name || a.mask || 'Account',
        balance: Number(a.balances?.current ?? a.balances?.available ?? 0) || 0,
        available: a.balances?.available ?? null,
        currency: a.balances?.iso_currency_code || 'USD',
        class: cls,
        source: 'plaid',
        metadata: a as any,
        created_at: now,
        updated_at: now,
        is_closed: false,
        institution: null,
      }
    })
    if (rows.length) {
      const { error: accErr } = await admin.from('accounts').upsert(rows as any, { onConflict: 'user_id,external_id' })
      if (accErr) return new Response(JSON.stringify({ error: accErr.message }), { status: 500 })
      // Invalidate caches so linked accounts display immediately
      try {
        const redis = getRedis?.()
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
    }

    // Trigger an immediate sync for this item in background; forward auth so user-scoped sync is authorized
    const base = process.env.NEXT_PUBLIC_APP_URL || ''
    const authz = req.headers.get('authorization') || req.headers.get('Authorization') || ''
    fetch(`${base}/api/plaid/sync`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(authz ? { Authorization: authz } : {}),
      },
      body: JSON.stringify({ item_id })
    }).catch(() => {})

    return new Response(JSON.stringify({ ok: true, item_id, accounts: rows.length }), { status: 200 })
  } catch (e: any) {
    return new Response(JSON.stringify({ error: e?.message || 'Exchange failed' }), { status: 400 })
  }
}

function mapPlaidTypeToClass(type?: string, subtype?: string) {
  const t = (type || '').toLowerCase()
  if (t === 'depository') return 'depository'
  if (t === 'credit') return 'credit'
  if (t === 'loan') return 'loan'
  if (t === 'investment' || t === 'brokerage' || t === 'securities') return 'investment'
  return 'other'
}
