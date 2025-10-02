import { NextRequest } from 'next/server'
import { supabaseFromRequest } from '@/lib/supabase-from-request'
import { supabaseAdmin } from '@/lib/supabase'
import { getStripe, appUrl } from '@/lib/stripe'

export const runtime = 'nodejs'

async function ensureCustomer(userId: string, email?: string | null) {
  const admin = supabaseAdmin()
  const { data: bill } = await admin.from('user_billing' as any).select('customer_id').eq('user_id', userId).single()
  const stripe = getStripe()
  const row: any = bill as any
  if (row?.customer_id) return row.customer_id as string
  const customer = await stripe.customers.create({ email: email || undefined, metadata: { user_id: userId } })
  const now = new Date().toISOString()
  await admin.from('user_billing' as any).upsert({ user_id: userId, customer_id: customer.id, created_at: now, updated_at: now }, { onConflict: 'user_id' })
  return customer.id
}

export async function POST(req: NextRequest) {
  try {
    const sb = supabaseFromRequest(req)
    const { data: me } = await sb.auth.getUser()
    if (!me.user) return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 })
    const { priceId, mode } = await req.json().catch(() => ({}))
    const price = priceId || process.env.STRIPE_PRICE_ID
    if (!price) return new Response(JSON.stringify({ error: 'Missing priceId/STRIPE_PRICE_ID' }), { status: 400 })
    const customerId = await ensureCustomer(me.user.id, me.user.email)
    const stripe = getStripe()
    const success = `${appUrl()}/dashboard?billing=success`
    const cancel = `${appUrl()}/dashboard?billing=cancel`
    const session = await stripe.checkout.sessions.create({
      mode: (mode as any) || 'subscription',
      customer: customerId,
      allow_promotion_codes: true,
      line_items: [{ price, quantity: 1 }],
      success_url: success,
      cancel_url: cancel,
      metadata: { user_id: me.user.id },
    })
    return new Response(JSON.stringify({ url: session.url }), { status: 200 })
  } catch (e: any) {
    return new Response(JSON.stringify({ error: e?.message || 'Checkout failed' }), { status: 400 })
  }
}
