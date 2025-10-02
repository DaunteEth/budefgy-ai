import { NextRequest } from 'next/server'

export async function GET(_req: NextRequest) {
  try {
    const publishableKey = process.env.STRIPE_PUBLISHABLE_KEY
    if (!publishableKey) return new Response(JSON.stringify({ error: 'Missing STRIPE_PUBLISHABLE_KEY' }), { status: 500 })
    const priceId = process.env.STRIPE_PRICE_ID || null
    const annualPriceId = process.env.STRIPE_ANNUAL_PRICE_ID || null
    return new Response(JSON.stringify({ publishableKey, priceId, annualPriceId }), { status: 200 })
  } catch (e: any) {
    return new Response(JSON.stringify({ error: e?.message || 'Config error' }), { status: 400 })
  }
}
