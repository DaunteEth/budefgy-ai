import { NextRequest } from 'next/server'
import { supabaseFromRequest } from '@/lib/supabase-from-request'
import { supabaseAdmin } from '@/lib/supabase'
import { plaidHttp } from '@/lib/plaid/client'
import { getRedis } from '@/lib/redis'

export async function POST(req: NextRequest) {
  try {
    const env = (process.env.PLAID_ENV || 'sandbox').toLowerCase()
    if (process.env.NODE_ENV === 'production' || env !== 'sandbox') {
      return new Response(JSON.stringify({ error: 'Sandbox connect not available' }), { status: 403 })
    }

    const dbUser = supabaseFromRequest(req)
    const { data: me } = await dbUser.auth.getUser()
    if (!me.user) return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 })

    const products = String(process.env.PLAID_PRODUCTS || 'transactions').split(',').map(s => s.trim()).filter(Boolean)
    const institution_id = 'ins_3' // Platypus Bank (Plaid sandbox)

    // 1) Create sandbox public token
    const pub = await plaidHttp.sandboxPublicTokenCreate({ institution_id, initial_products: products as any })
    const public_token: string = pub.public_token

    // 2) Exchange to access_token and upsert plaid_items
    const exchanged = await plaidHttp.itemPublicTokenExchange({ public_token })
    const access_token: string = exchanged.access_token
    const item_id: string = exchanged.item_id

    const admin = supabaseAdmin()
    const now = new Date().toISOString()
    const { error: upErr } = await admin
      .from('plaid_items' as any)
      .upsert({ user_id: me.user.id, item_id, access_token, cursor: null, created_at: now, updated_at: now }, { onConflict: 'item_id' })
    if (upErr) return new Response(JSON.stringify({ error: upErr.message }), { status: 500 })

    // 3) Prime accounts for immediate UI reflection
    try {
      const accs = await plaidHttp.accountsGet({ access_token })
      const rows = (accs.accounts || []).map((a: any) => ({
        user_id: me.user.id,
        external_id: a.account_id,
        name: a.name || a.official_name || a.mask || 'Account',
        balance: Number(a.balances?.current ?? a.balances?.available ?? 0) || 0,
        available: a.balances?.available ?? null,
        currency: a.balances?.iso_currency_code || 'USD',
        class: (a.type || '').toLowerCase() === 'depository' ? 'depository' : (a.type || '').toLowerCase() === 'credit' ? 'credit' : (a.type || '').toLowerCase() === 'loan' ? 'loan' : ((a.type || '').toLowerCase().includes('investment') ? 'investment' : 'other'),
        source: 'plaid',
        metadata: a as any,
        created_at: now,
        updated_at: now,
        is_closed: false,
        institution: null,
      }))
      if (rows.length) {
        const { error: accErr } = await admin.from('accounts').upsert(rows as any, { onConflict: 'user_id,external_id' })
        if (accErr) throw new Error(accErr.message)
      }
      const redis = getRedis?.()
      if (redis) {
        await Promise.allSettled([
          redis.del(`accounts:list:${me.user.id}`),
          redis.del(`metrics:progress:${me.user.id}`),
          redis.del(`metrics:progress:v2:${me.user.id}`),
          redis.del(`strategy:summary:${me.user.id}`),
          redis.del(`recs:feed:${me.user.id}`),
          redis.del(`signals:feed:${me.user.id}`),
        ])
      }
    } catch {}

    // 4) Trigger background sync
    const base = process.env.NEXT_PUBLIC_APP_URL || process.env.NEXTAUTH_URL || ''
    const authz = req.headers.get('authorization') || req.headers.get('Authorization') || ''
    fetch(`${base}/api/plaid/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(authz ? { Authorization: authz } : {}) },
      body: JSON.stringify({ item_id })
    }).catch(() => {})

    return new Response(JSON.stringify({ ok: true, item_id }), { status: 200 })
  } catch (e: any) {
    return new Response(JSON.stringify({ error: e?.message || 'Sandbox connect failed' }), { status: 400 })
  }
}
