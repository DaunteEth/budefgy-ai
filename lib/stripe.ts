import Stripe from 'stripe'

let stripe: Stripe | null = null

export function getStripe() {
  if (!stripe) {
    const key = process.env.STRIPE_SECRET_KEY
    if (!key) throw new Error('Missing STRIPE_SECRET_KEY')
    const apiVersion = process.env.STRIPE_API_VERSION as Stripe.LatestApiVersion | undefined
    stripe = new Stripe(key, { apiVersion })
  }
  return stripe
}

export function appUrl() {
  return process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'
}
