import { NextRequest } from 'next/server'
import { supabaseFromRequest } from '@/lib/supabase-from-request'
import { supabaseAdmin } from '@/lib/supabase'
import { getRedis } from '@/lib/redis'
import { generateRecommendations } from '@/lib/recommendations/engine'
import type { Database } from '@/lib/supabase/types'

type AccountInsert = Database['public']['Tables']['accounts']['Insert']
type AssetInsert = Database['public']['Tables']['assets']['Insert']
type DebtInsert = Database['public']['Tables']['debts']['Insert']
type RecurringInsert = Database['public']['Tables']['recurring_transactions']['Insert']
type TransactionInsert = Database['public']['Tables']['transactions']['Insert']

function ok(data: any, status = 200) {
  return new Response(JSON.stringify({ ok: true, data }), { status, headers: { 'Content-Type': 'application/json' } })
}
function err(message: string, status = 400) {
  return new Response(JSON.stringify({ ok: false, error: message }), { status })
}

export async function POST(req: NextRequest) {
  try {
    const env = (process.env.PLAID_ENV || 'sandbox').toLowerCase()
    if (process.env.NODE_ENV === 'production') return err('Not available in production', 403)

    const dbUser = supabaseFromRequest(req)
    const { data: me } = await dbUser.auth.getUser()
    const userId = me.user?.id
    if (!userId) return err('Unauthorized', 401)

    const admin = supabaseAdmin()
    const now = new Date().toISOString()
    // Seed Accounts
    let accountsInserted = 0
    try {
      const accountRows: AccountInsert[] = [
        {
          user_id: userId,
          name: 'Household Checking',
          class: 'depository',
          currency: 'USD',
          balance: 8500,
          available: 8500,
          source: 'manual',
          created_at: now,
          updated_at: now,
        },
        {
          user_id: userId,
          name: 'Savings',
          class: 'depository',
          currency: 'USD',
          balance: 12000,
          available: 12000,
          source: 'manual',
          created_at: now,
          updated_at: now,
        },
      ]
      const { data: accIns } = await admin.from('accounts').insert(accountRows).select('id')
      accountsInserted = accIns?.length || 0
    } catch {}

    // Seed Assets
    let assetsInserted = 0
    try {
      const assetRows: AssetInsert[] = [
        { user_id: userId, name: 'Primary Home', type: 'real_estate', value: 450000, created_at: now, updated_at: now },
        { user_id: userId, name: 'Car', type: 'vehicle', value: 18000, created_at: now, updated_at: now },
      ]
      const { data: aIns } = await admin.from('assets').insert(assetRows).select('id')
      assetsInserted = aIns?.length || 0
    } catch {}

    // Seed Debts (APR as decimal fraction)
    let debtsInserted = 0
    try {
      const debtRows: DebtInsert[] = [
        {
          user_id: userId,
          name: 'Mortgage',
          balance: 380000,
          apr: 0.055,
          min_payment_method: 'AMORTIZED_SCHEDULE',
          term_months: 360,
          created_at: now,
          updated_at: now,
        },
        {
          user_id: userId,
          name: 'Credit Card',
          balance: 3200,
          apr: 0.249,
          min_payment_method: 'AMORTIZED_SCHEDULE',
          min_payment_amount: 75,
          created_at: now,
          updated_at: now,
        },
      ]
      const { data: dIns } = await admin.from('debts').insert(debtRows).select('id')
      debtsInserted = dIns?.length || 0
    } catch {}
    // Seed Recurring
    let recurringInserted = 0
    try {
      const recurringRows: RecurringInsert[] = [
        {
          user_id: userId,
          name: 'Monthly Rent',
          direction: 'debit',
          amount_estimate: 2200,
          cadence: 'monthly',
          next_due_date: new Date(Date.now() + 4 * 24 * 60 * 60 * 1000).toISOString(),
          created_at: now,
          updated_at: now,
        },
        {
          user_id: userId,
          name: 'Salary',
          direction: 'credit',
          amount_estimate: 7000,
          cadence: 'monthly',
          next_due_date: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString(),
          created_at: now,
          updated_at: now,
        },
      ]
      const { data: rIns } = await admin.from('recurring_transactions').insert(recurringRows).select('id')
      recurringInserted = rIns?.length || 0
    } catch {}

    // Seed Transactions using first account
    let transactionsInserted = 0
    try {
      const { data: accAny } = await admin.from('accounts').select('id').eq('user_id', userId).limit(1)
      const aid = accAny?.[0]?.id
      if (aid) {
        const txRows: Array<TransactionInsert & { occurred_at: string }> = [
          {
            user_id: userId,
            account_id: aid,
            amount: -2200,
            description: 'Monthly Rent',
            category: 'Housing',
            posted_at: now,
            occurred_at: now,
            pending: false,
            source: 'manual',
            txn_type: 'debit',
            created_at: now,
          },
          {
            user_id: userId,
            account_id: aid,
            amount: 7000,
            description: 'Salary',
            category: 'Income',
            posted_at: now,
            occurred_at: now,
            pending: false,
            source: 'manual',
            txn_type: 'credit',
            created_at: now,
          },
        ]
        const { data: tIns } = await admin
          .from('transactions' as any)
          .insert(txRows as any)
          .select('id')
        transactionsInserted = tIns?.length || 0
      }
    } catch {}

    // Invalidate caches and trigger recommendations
    try {
      const redis = getRedis()
      if (redis) {
        await Promise.allSettled([
          redis.del(`accounts:list:${userId}`),
          redis.del(`tx:list:${userId}:default`),
          redis.del(`recurring:list:${userId}`),
          redis.del(`recs:feed:${userId}`),
          redis.del(`signals:feed:${userId}`),
          redis.del(`metrics:progress:${userId}`),
          redis.del(`metrics:progress:v2:${userId}`),
          redis.del(`strategy:summary:${userId}`),
        ])
      }
      await generateRecommendations(userId)
    } catch {}

    return ok({ accountsInserted, assetsInserted, debtsInserted, recurringInserted, transactionsInserted })
  } catch (e: any) {
    return err(e?.message || 'Seed failed', 400)
  }
}
