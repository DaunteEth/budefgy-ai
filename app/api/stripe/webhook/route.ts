import { NextRequest } from 'next/server'
import { getStripe } from '@/lib/stripe'
import { supabaseAdmin } from '@/lib/supabase'

export const runtime = 'nodejs'

async function constructEvent(req: NextRequest) {
  const sig = req.headers.get('stripe-signature')
  const secret = process.env.STRIPE_WEBHOOK_SECRET
  if (!sig || !secret) throw new Error('Missing Stripe signature or webhook secret')
  const raw = await req.text()
  const stripe = getStripe()
  return stripe.webhooks.constructEvent(raw, sig, secret)
}

async function updateBillingByUserId(userId: string, patch: any) {
  const admin = supabaseAdmin()
  await admin.from('user_billing' as any).upsert({ user_id: userId, ...patch }, { onConflict: 'user_id' })
}

async function updateBillingByCustomerId(customerId: string, patch: any) {
  const admin = supabaseAdmin()
  const { data } = await admin.from('user_billing' as any).select('user_id').eq('customer_id', customerId).single()
  const row: any = data as any
  if (row?.user_id) {
    await admin.from('user_billing' as any).update(patch).eq('user_id', row.user_id)
  }
}

export async function POST(req: NextRequest) {
  try {
    const evt = await constructEvent(req)
    switch (evt.type) {
      case 'checkout.session.completed': {
        const s: any = evt.data.object
        const userId: string | undefined = s?.metadata?.user_id
        const customer: string | undefined = s?.customer || undefined
        const subscription: string | undefined = (s?.subscription as string) || undefined
        if (userId) {
          const patch: any = { status: 'active' }
          if (customer) patch.customer_id = customer
          if (subscription) patch.subscription_id = subscription
          await updateBillingByUserId(userId, patch)
        } else if (customer) {
          await updateBillingByCustomerId(customer, { subscription_id: subscription || null, status: 'active' })
        }
        break
      }
      case 'customer.subscription.created':
      case 'customer.subscription.updated': {
        const sub: any = evt.data.object
        const end = sub?.current_period_end ? new Date(sub.current_period_end * 1000).toISOString() : null
        await updateBillingByCustomerId(sub.customer as string, {
          subscription_id: sub.id,
          status: sub.status,
          current_period_end: end,
        })
        break
      }
      case 'customer.subscription.deleted': {
        const sub: any = evt.data.object
        const end = sub?.current_period_end ? new Date(sub.current_period_end * 1000).toISOString() : null
        await updateBillingByCustomerId(sub.customer as string, { status: 'canceled', current_period_end: end })
        break
      }
      case 'invoice.payment_succeeded': {
        const inv: any = evt.data.object
        const line = inv?.lines?.data?.[0]
        const end = line?.period?.end ? new Date(line.period.end * 1000).toISOString() : null
        await updateBillingByCustomerId(inv.customer as string, { status: 'active', current_period_end: end })
        break
      }
      case 'invoice.payment_failed': {
        const inv: any = evt.data.object
        await updateBillingByCustomerId(inv.customer as string, { status: 'past_due' })
        break
      }
      default:
        break
    }
    return new Response(JSON.stringify({ received: true }), { status: 200 })
  } catch (e: any) {
    return new Response(JSON.stringify({ error: e?.message || 'Webhook error' }), { status: 400 })
  }
}
