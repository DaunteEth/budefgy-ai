const env = (process.env.PLAID_ENV || 'production').toLowerCase()
const baseUrl = env === 'sandbox' ? 'https://sandbox.plaid.com' : env === 'development' ? 'https://development.plaid.com' : 'https://production.plaid.com'

function authBody<T extends Record<string, any>>(body: T) {
  const client_id = process.env.PLAID_CLIENT_ID
  const secret = process.env.PLAID_SECRET
  if (!client_id || !secret) throw new Error('Missing PLAID_CLIENT_ID/PLAID_SECRET')
  return { client_id, secret, ...body }
}

async function postJson(path: string, body: any) {
  const res = await fetch(`${baseUrl}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!res.ok) {
    let err: any
    try { err = await res.json() } catch { err = { error_message: res.statusText } }
    throw new Error(err?.error_message || 'Plaid request failed')
  }
  return res.json()
}

export const plaidHttp = {
  async linkTokenCreate(body: {
    client_name: string
    language: string
    country_codes: string[]
    products: string[]
    user: { client_user_id: string }
    webhook?: string
  }) {
    return postJson('/link/token/create', authBody(body))
  },
  async itemPublicTokenExchange(body: { public_token: string }) {
    return postJson('/item/public_token/exchange', authBody(body))
  },
  async sandboxPublicTokenCreate(body: { institution_id: string; initial_products: string[] }) {
    return postJson('/sandbox/public_token/create', authBody(body))
  },
  async transactionsSync(body: { access_token: string; cursor?: string }) {
    return postJson('/transactions/sync', authBody(body))
  },
  async accountsGet(body: { access_token: string }) {
    return postJson('/accounts/get', authBody(body))
  },
  async investmentsHoldingsGet(body: { access_token: string }) {
    return postJson('/investments/holdings/get', authBody(body))
  },
  async liabilitiesGet(body: { access_token: string }) {
    return postJson('/liabilities/get', authBody(body))
  },
  async webhookVerificationKeyGet(body: { key_id: string }) {
    return postJson('/webhook_verification_key/get', authBody(body))
  },
}
