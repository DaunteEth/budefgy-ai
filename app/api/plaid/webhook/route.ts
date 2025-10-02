import { NextRequest } from 'next/server'
import { jwtVerify, createLocalJWKSet } from 'jose'
import { plaidHttp } from '@/lib/plaid/client'
import { supabaseAdmin } from '@/lib/supabase'

// Plaid sends a JWT in Plaid-Verification header with ES256
// The payload contains request_body_sha256 to match against the raw body SHA-256 (hex)
async function verifyPlaidJWT(jwt: string, rawBody: string): Promise<boolean> {
  const header = JSON.parse(Buffer.from(jwt.split('.')[0], 'base64url').toString('utf8')) as { alg: string; kid: string }
  if (!header || header.alg !== 'ES256' || !header.kid) return false
  const keyRes = await plaidHttp.webhookVerificationKeyGet({ key_id: header.kid })
  const jwks = { keys: [keyRes.data.key] } as any
  const JWKS = createLocalJWKSet(jwks)
  const { payload } = await jwtVerify(jwt, JWKS, { algorithms: ['ES256'] })
  const bodyHash = await sha256Hex(rawBody)
  return typeof (payload as any).request_body_sha256 === 'string' && (payload as any).request_body_sha256 === bodyHash
}

async function sha256Hex(s: string) {
  const enc = new TextEncoder().encode(s)
  // @ts-ignore
  const buf = await crypto.subtle.digest('SHA-256', enc)
  const bytes = Array.from(new Uint8Array(buf))
  return bytes.map((b) => b.toString(16).padStart(2, '0')).join('')
}

export const runtime = 'nodejs'

export async function POST(req: NextRequest) {
  const verification = req.headers.get('plaid-verification') || req.headers.get('Plaid-Verification')
  const webhookId = req.headers.get('plaid-webhook-id') || req.headers.get('Plaid-Webhook-Id') || null
  const raw = await req.text() // IMPORTANT: read raw body for hash check
  try {
    if (!verification) return new Response('Missing verification', { status: 400 })
    const ok = await verifyPlaidJWT(verification, raw)
    if (!ok) return new Response('Invalid signature', { status: 401 })
    const evt = JSON.parse(raw)

    // Persist idempotently
    const admin = supabaseAdmin()
    const delivery_id = webhookId || `${evt?.webhook_type || 'unknown'}:${evt?.webhook_code || 'unknown'}:${evt?.item_id || 'noitem'}:${await sha256Hex(raw)}`

    // Attempt insert; if duplicate delivery_id (unique), acknowledge and exit
    const ins = await admin
      .from('plaid_webhook_events' as any)
      .insert({
        item_id: evt?.item_id || null,
        webhook_type: evt?.webhook_type || null,
        webhook_code: evt?.webhook_code || null,
        delivery_id,
        payload: evt,
        status: 'pending',
      })
      .select('id')
      .single()

    if (ins.error) {
      const code = (ins.error as any)?.code
      if (code === '23505') {
        // duplicate key (unique delivery_id)
        return new Response(JSON.stringify({ received: true, duplicate: true }), { status: 200 })
      }
      throw ins.error
    }

    // Minimal handling: trigger sync on SYNC_UPDATES_AVAILABLE
    if (evt.webhook_type === 'TRANSACTIONS' && evt.webhook_code === 'SYNC_UPDATES_AVAILABLE' && evt.item_id) {
      try {
        await fetch(`${process.env.NEXT_PUBLIC_APP_URL || ''}/api/plaid/sync`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-cron-secret': process.env.CRON_SECRET || '' },
          body: JSON.stringify({ item_id: evt.item_id, source_delivery_id: delivery_id })
        })
        await admin.from('plaid_webhook_events' as any).update({ processed_at: new Date().toISOString(), status: 'processed' }).eq('delivery_id', delivery_id)
      } catch (e: any) {
        await admin.from('plaid_webhook_events' as any).update({ processed_at: new Date().toISOString(), status: 'error', error: e?.message || 'sync trigger failed' }).eq('delivery_id', delivery_id)
      }
    } else {
      // Mark processed even if no action needed
      await admin.from('plaid_webhook_events' as any).update({ processed_at: new Date().toISOString(), status: 'processed' }).eq('delivery_id', delivery_id)
    }

    return new Response(JSON.stringify({ received: true }), { status: 200 })
  } catch (e: any) {
    try {
      const evt = raw ? JSON.parse(raw) : null
      const delivery_id = req.headers.get('plaid-webhook-id') || req.headers.get('Plaid-Webhook-Id') || (evt ? `${evt?.webhook_type}:${evt?.webhook_code}:${evt?.item_id}:${await sha256Hex(raw)}` : null)
      if (delivery_id) {
        const admin = supabaseAdmin()
        await admin.from('plaid_webhook_events' as any).update({ processed_at: new Date().toISOString(), status: 'error', error: e?.message || 'Webhook error' }).eq('delivery_id', delivery_id)
      }
    } catch {}
    return new Response(JSON.stringify({ error: e?.message || 'Webhook error' }), { status: 400 })
  }
}
