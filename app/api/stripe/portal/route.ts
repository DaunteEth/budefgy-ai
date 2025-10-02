import { NextRequest } from 'next/server'
import { supabaseFromRequest } from '@/lib/supabase-from-request'
import { supabaseAdmin } from '@/lib/supabase'
import { getStripe, appUrl } from '@/lib/stripe'

export const runtime = 'nodejs'

async function getOrCreateCustomer(userId: string, email?: string | null) {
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
    const customerId = await getOrCreateCustomer(me.user.id, me.user.email)
    const stripe = getStripe()
    const session = await stripe.billingPortal.sessions.create({
      customer: customerId,
      return_url: `${appUrl()}/dashboard`,
    })
    return new Response(JSON.stringify({ url: session.url }), { status: 200 })
  } catch (e: any) {
    return new Response(JSON.stringify({ error: e?.message || 'Portal session failed' }), { status: 400 })
  }
}
