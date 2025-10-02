import { NextRequest } from 'next/server'
import { supabaseFromRequest } from '@/lib/supabase-from-request'
import { supabaseAdmin } from '@/lib/supabase'
import { plaidHttp } from '@/lib/plaid/client'
import { withLock, getRedis } from '@/lib/redis'
import { generateRecommendations } from '@/lib/recommendations/engine'

function rid() {
  try {
    // @ts-ignore
    if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID()
  } catch {}
  return Math.random().toString(36).slice(2) + Date.now().toString(36)
}

export async function POST(req: NextRequest) {
  try {
    const dbUser = supabaseFromRequest(req)
    const { data: me } = await dbUser.auth.getUser()
    const cronSecret = req.headers.get('x-cron-secret') || ''
    const isCron = !!process.env.CRON_SECRET && cronSecret === process.env.CRON_SECRET
    if (!me.user && !isCron) return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 })
    const user_id = me.user?.id || null

    const body = await req.json().catch(() => ({})) as any
    const item_id: string | undefined = body.item_id || body.itemId

    const admin = supabaseAdmin()

    // Load items to sync
    let items: { user_id: string; item_id: string; access_token: string; cursor: string | null }[] = []
    if (item_id) {
      const { data, error } = await admin.from('plaid_items' as any).select('user_id, item_id, access_token, cursor').eq('item_id', item_id).single()
      const row: any = data as any
      if (error || !row) return new Response(JSON.stringify({ error: 'Item not found' }), { status: 404 })
      if (user_id && row.user_id !== user_id) return new Response(JSON.stringify({ error: 'Forbidden' }), { status: 403 })
      items = [row]
    } else if (user_id) {
      const { data, error } = await admin.from('plaid_items' as any).select('user_id, item_id, access_token, cursor').eq('user_id', user_id)
      if (error) return new Response(JSON.stringify({ error: error.message }), { status: 500 })
      items = (data || []) as any
    } else if (isCron) {
      const { data, error } = await admin.from('plaid_items' as any).select('user_id, item_id, access_token, cursor')
      if (error) return new Response(JSON.stringify({ error: error.message }), { status: 500 })
      items = (data || []) as any
    }

    const now = new Date().toISOString()
    const touchedUsers = new Set<string>()

    for (const it of items) {
      const lockKey = `plaid:sync:lock:${it.item_id}`
      // Run-key to track this attempt idempotently
      const run_key = `${it.item_id}:${Date.now()}:${rid()}`
      // Create sync run row (service role)
      const { data: runRow } = await admin.from('plaid_sync_runs' as any).insert({
        user_id: it.user_id,
        item_id: it.item_id,
        run_key,
        status: 'running',
        started_at: new Date().toISOString(),
      }).select('id').single()

      const did = await withLock(lockKey, 30, async () => {
        let cursor = it.cursor || null
        let has_more = true

        const stats = { accounts: 0, debts: 0, investments: 0, tx_upserts: 0, tx_removed: 0 }
        const startedAt = Date.now()

        // 1) Refresh accounts and build external->internal accounts map
        const accRes = await plaidHttp.accountsGet({ access_token: it.access_token })
        const accNow = new Date().toISOString()
        const accRows = (accRes.accounts || []).map((a: any) => ({
          user_id: it.user_id,
          external_id: a.account_id,
          name: a.name || a.official_name || a.mask || 'Account',
          balance: Number(a.balances?.current ?? a.balances?.available ?? 0) || 0,
          available: a.balances?.available ?? null,
          currency: a.balances?.iso_currency_code || 'USD',
          class: (a.type || '').toLowerCase() === 'depository' ? 'depository' :
                 (a.type || '').toLowerCase() === 'credit' ? 'credit' :
                 (a.type || '').toLowerCase() === 'loan' ? 'loan' :
                 (a.type || '').toLowerCase().includes('investment') || (a.type || '').toLowerCase().includes('securities') || (a.type || '').toLowerCase().includes('brokerage') ? 'investment' : 'other',
          source: 'plaid',
          metadata: a as any,
          updated_at: accNow,
          institution: null,
          is_closed: false,
        }))
        if (accRows.length) {
          const { error: accUpErr } = await admin.from('accounts').upsert(accRows as any, { onConflict: 'user_id,external_id' })
          if (accUpErr) throw new Error(accUpErr.message)
          stats.accounts = accRows.length
        }
        const extIds = (accRes.accounts || []).map((a: any) => a.account_id)
        const { data: acctMapRows, error: acctMapErr } = await admin
          .from('accounts')
          .select('id, external_id')
          .eq('user_id', it.user_id)
          .in('external_id', extIds)
        if (acctMapErr) throw new Error(acctMapErr.message)
        const acctMap: Record<string, string> = Object.fromEntries((acctMapRows || []).map((r: any) => [r.external_id as string, r.id as string]))

        // 2) Liabilities → debts upsert (idempotent)
        try {
          const liab = await plaidHttp.liabilitiesGet({ access_token: it.access_token })
          const debtRows: any[] = []
          const nowIso = new Date().toISOString()
          // Credit cards
          for (const c of liab?.liabilities?.credit ?? []) {
            const internalId = acctMap[c.account_id]
            if (!internalId) continue
            const aprs = (c.aprs || []) as any[]
            const purchaseApr = aprs.find((a) => a.apr_type === 'purchase_apr')?.apr_percentage
            const highestApr = Math.max(0, ...aprs.map((a) => Number(a.apr_percentage) || 0))
            const apr = Number(purchaseApr ?? highestApr ?? 0) / 100
            debtRows.push({
              user_id: it.user_id,
              account_id: internalId,
              name: c.last_statement_issue_date ? `Credit ${c.last_statement_issue_date}` : 'Credit Card',
              balance: Number(c.last_statement_balance ?? 0),
              apr: isFinite(apr) ? apr : 0,
              min_payment_method: 'FIXED',
              min_payment_amount: c.minimum_payment_amount != null ? Number(c.minimum_payment_amount) : null,
              opened_date: null,
              maturity_date: null,
              payment_frequency: 'monthly',
              term_months: null,
              metadata: c as any,
              updated_at: nowIso,
              created_at: nowIso,
            })
          }
          // Student loans
          for (const s of liab?.liabilities?.student ?? []) {
            const internalId = acctMap[s.account_id]
            if (!internalId) continue
            const rate = Number(s.interest_rate_percentage || 0) / 100
            debtRows.push({
              user_id: it.user_id,
              account_id: internalId,
              name: s.loan_name || 'Student Loan',
              balance: Number(s.outstanding_balance ?? 0),
              apr: isFinite(rate) ? rate : 0,
              min_payment_method: 'AMORTIZED_SCHEDULE',
              min_payment_amount: s.minimum_payment_amount != null ? Number(s.minimum_payment_amount) : null,
              opened_date: s.origination_date ? new Date(s.origination_date).toISOString() : null,
              maturity_date: s.expected_payoff_date ? new Date(s.expected_payoff_date).toISOString() : null,
              payment_frequency: 'monthly',
              term_months: null,
              metadata: s as any,
              updated_at: nowIso,
              created_at: nowIso,
            })
          }
          // Mortgages
          for (const m of liab?.liabilities?.mortgage ?? []) {
            const internalId = acctMap[m.account_id]
            if (!internalId) continue
            const rate = Number(m.interest_rate?.percentage || 0) / 100
            debtRows.push({
              user_id: it.user_id,
              account_id: internalId,
              name: m.mortgage_type || 'Mortgage',
              balance: Number(m.current_principal ?? 0),
              apr: isFinite(rate) ? rate : 0,
              min_payment_method: 'AMORTIZED_SCHEDULE',
              min_payment_amount: m.next_monthly_payment != null ? Number(m.next_monthly_payment) : null,
              opened_date: m.origination_date ? new Date(m.origination_date).toISOString() : null,
              maturity_date: m.maturity_date ? new Date(m.maturity_date).toISOString() : null,
              payment_frequency: 'monthly',
              term_months: m.term?.original_term_months ?? null,
              metadata: m as any,
              updated_at: nowIso,
              created_at: nowIso,
            })
          }
          if (debtRows.length) {
            const { error: dErr } = await admin.from('debts').upsert(debtRows as any, { onConflict: 'user_id,account_id' })
            if (dErr) throw new Error(dErr.message)
            stats.debts = debtRows.length
          }
        } catch (e) {
          // Liabilities may not be enabled for the item; ignore
        }

        // 3) Investments holdings → upsert
        try {
          const inv = await plaidHttp.investmentsHoldingsGet({ access_token: it.access_token })
          const holdings = inv?.holdings || []
          const secs = inv?.securities || []
          const secById: Record<string, any> = Object.fromEntries(secs.map((s: any) => [s.security_id, s]))
          const today = new Date().toISOString().slice(0, 10)
          if (holdings.length) {
            const rows = holdings.map((h: any) => {
              const sec = secById[h.security_id] || {}
              const price = Number(h.institution_price ?? sec.close_price ?? 0) || 0
              const qty = Number(h.quantity ?? 0) || 0
              const val = Number(h.institution_value ?? price * qty) || 0
              return {
                user_id: it.user_id,
                account_external_id: h.account_id,
                account_id: acctMap[h.account_id] || null,
                security_id: h.security_id,
                quantity: qty,
                cost_basis: h.cost_basis != null ? Number(h.cost_basis) : null,
                price,
                value: val,
                as_of: today as any,
                original: h as any,
                updated_at: new Date().toISOString(),
              }
            })
            if (rows.length) {
              const { error: invErr } = await admin.from('investment_holdings' as any).upsert(rows as any, { onConflict: 'user_id,account_external_id,security_id' })
              if (invErr) throw new Error(invErr.message)
              stats.investments = rows.length
            }
          }
        } catch (e) {
          // Investments may not be enabled for the item; ignore
        }

        while (has_more) {
          const resp = await plaidHttp.transactionsSync({ access_token: it.access_token, cursor: cursor || undefined })
          const { added, modified, removed, next_cursor, has_more: more } = resp
          cursor = next_cursor
          has_more = !!more

          const upserts = [...(added || []), ...(modified || [])]
          if (upserts.length > 0) {
            const ptRows = upserts.map((t) => ({
              user_id: it.user_id,
              item_id: it.item_id,
              account_id: t.account_id,
              transaction_id: t.transaction_id,
              amount: Number(t.amount),
              name: t.name || t.merchant_name || t.original_description || null,
              merchant_name: t.merchant_name || null,
              date: t.date ? new Date(t.date) : null,
              pending: !!t.pending,
              original: t as any,
              posted_at: t.date ? new Date(t.date) : null,
              created_at: now,
            }))
            const { error: ptErr } = await admin.from('plaid_transactions' as any).upsert(ptRows, { onConflict: 'transaction_id' })
            if (ptErr) throw new Error(ptErr.message)

            // Normalize: Upsert into transactions by (user_id, external_id)
            const txRowsAll = upserts.map((t) => ({
              user_id: it.user_id,
              account_id: acctMap[t.account_id] || null, // map external->internal; drop if missing
              amount: Number(t.amount),
              category: (t.personal_finance_category?.primary || t.category?.[0]) ?? null,
              description: t.name || t.merchant_name || t.original_description || null,
              external_id: t.transaction_id,
              merchant: t.merchant_name || null,
              occurred_at: t.date ? new Date(t.date).toISOString() : null,
              original: t as any,
              pending: !!t.pending,
              posted_at: t.date ? new Date(t.date).toISOString() : now,
              source: 'plaid',
              txn_type: Number(t.amount) < 0 ? 'credit' : 'debit',
            }))
            const txRows = txRowsAll.filter((r) => !!r.account_id)
            if (txRows.length) {
              const { error: txErr } = await admin.from('transactions').upsert(txRows as any, { onConflict: 'user_id,external_id' })
              if (txErr) throw new Error(txErr.message)
              stats.tx_upserts += txRows.length
            }
          }

          if (removed && removed.length > 0) {
            const removedIds = removed.map((r: any) => r.transaction_id)
            await admin.from('transactions').delete().in('external_id', removedIds).eq('user_id', it.user_id)
            await admin.from('plaid_transactions' as any).delete().in('transaction_id', removedIds).eq('user_id', it.user_id)
            stats.tx_removed += removedIds.length
          }
        }

        const { error: curErr } = await admin.from('plaid_items' as any).update({ cursor }).eq('item_id', it.item_id)
        if (curErr) throw new Error(curErr.message)

        // Mark user as touched for downstream recommendation regeneration
        touchedUsers.add(it.user_id)

        // Mark run success with stats
        const finished = new Date().toISOString()
        await admin.from('plaid_sync_runs' as any).update({ finished_at: finished, status: 'success', stats }).eq('run_key', run_key)
      })

      if (!did) {
        // Another worker holds the lock; mark run as already-running and skip
        await admin.from('plaid_sync_runs' as any).update({ finished_at: new Date().toISOString(), status: 'error', stats: { skipped: true, reason: 'lock_held' } }).eq('run_key', run_key)
        continue
      }
    }

    // After syncing all items, regenerate recommendations per affected user
    const redis = getRedis()
    for (const uid of Array.from(touchedUsers)) {
      try {
        await generateRecommendations(uid)
        if (redis) {
          await Promise.allSettled([
            redis.del(`recs:feed:${uid}`),
            redis.del(`signals:feed:${uid}`),
            redis.del(`metrics:progress:${uid}`),
            redis.del(`metrics:progress:v2:${uid}`),
            redis.del(`tx:list:${uid}:default`),
            redis.del(`accounts:list:${uid}`),
            redis.del(`debts:list:${uid}`),
            redis.del(`assets:list:${uid}`),
            redis.del(`recurring:list:${uid}`),
            redis.del(`strategy:summary:${uid}`),
            redis.del(`strategy:schedule:${uid}`)
          ])
        }
      } catch {
        // ignore
      }
    }

    return new Response(JSON.stringify({ ok: true, count: items.length, users: Array.from(touchedUsers).length }), { status: 200 })
  } catch (e: any) {
    // Attempt to mark latest run as error is non-trivial here (no run_key in scope); just return error
    return new Response(JSON.stringify({ error: e?.message || 'Sync failed' }), { status: 400 })
  }
}
