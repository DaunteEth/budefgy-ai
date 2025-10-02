import { NextRequest, NextResponse } from 'next/server'
import { supabaseFromRequest } from '@/lib/supabase-from-request'

function env(name: string, fallback?: string) {
  const v = process.env[name]
  return (v == null || v === '') ? fallback : v
}

const PLAID_ENV = (env('PLAID_ENV', 'sandbox') || 'sandbox').toLowerCase()
const PLAID_BASE = PLAID_ENV === 'production'
  ? 'https://production.plaid.com'
  : PLAID_ENV === 'development' || PLAID_ENV === 'dev'
    ? 'https://development.plaid.com'
    : 'https://sandbox.plaid.com'

export async function POST(req: NextRequest) {
  try {
    const db = supabaseFromRequest(req)
    const { data: me } = await db.auth.getUser()
    const userId = me.user?.id
    if (!userId) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 })

    const client_id = env('PLAID_CLIENT_ID')
    const secret = env('PLAID_SECRET')
    if (!client_id || !secret) {
      return NextResponse.json({ ok: false, error: 'Missing Plaid credentials' }, { status: 500 })
    }

    const body = await req.json().catch(() => ({} as any))
    const client_user_id = userId
    const client_name = env('APP_NAME', 'Budgefy')!
    const country_codes = String(env('PLAID_COUNTRY_CODES', 'US') ?? 'US').split(',').map(s => s.trim()).filter(Boolean)
    const language = 'en'
    const products = String(env('PLAID_PRODUCTS', 'transactions') ?? 'transactions').split(',').map(s => s.trim()).filter(Boolean)
    const webhook = env('PLAID_WEBHOOK_URL') || body.webhook
    const redirect_uri = env('PLAID_REDIRECT_URI') || body.redirect_uri

    const payload: Record<string, any> = {
      client_id,
      secret,
      client_name,
      language,
      country_codes,
      user: { client_user_id },
      products,
    }
    if (webhook) payload.webhook = webhook
    if (redirect_uri) payload.redirect_uri = redirect_uri

    const res = await fetch(`${PLAID_BASE}/link/token/create`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      cache: 'no-store',
    })

    const json = await res.json().catch(() => ({}))
    if (!res.ok) {
      const msg = json?.error_message || json?.error_code || 'Plaid link token failed'
      return NextResponse.json({ ok: false, error: msg, details: json }, { status: res.status || 400 })
    }

    return NextResponse.json({ ok: true, link_token: json?.link_token, data: { link_token: json?.link_token }, request_id: json?.request_id })
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: e?.message || 'Failed to create link token' }, { status: 500 })
  }
}
