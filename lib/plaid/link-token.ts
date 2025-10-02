import { getRedis } from '@/lib/redis'
import { plaidHttp } from '@/lib/plaid/client'

export async function createLinkToken(params: { userId: string; redirectUri?: string }) {
  const { userId, redirectUri } = params
  const redis = getRedis()
  const key = `plaid:link_token:${userId}`
  if (redis) {
    try {
      const cached = await redis.get<string>(key)
      if (cached) return { link_token: cached, cached: true }
    } catch {}
  }

  const client_name = process.env.APP_NAME || 'Hybrid SaaS'
  const language = 'en'
  const country_codes = (process.env.PLAID_COUNTRY_CODES || 'US').split(',').map(s => s.trim()).filter(Boolean)
  const products = (process.env.PLAID_PRODUCTS || 'transactions,liabilities,investments').split(',').map(s => s.trim()).filter(Boolean)
  const webhook = process.env.PLAID_WEBHOOK_URL || undefined

  const body: any = {
    client_name,
    language,
    country_codes,
    products,
    user: { client_user_id: userId },
    ...(webhook ? { webhook } : {}),
    ...(redirectUri ? { redirect_uri: redirectUri } : {}),
  }

  const res = await plaidHttp.linkTokenCreate(body)
  const link_token: string = res.link_token
  if (redis && link_token) {
    try { await redis.set(key, link_token, { ex: 240 }) } catch {}
  }
  return { link_token, cached: false }
}
