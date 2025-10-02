import { supabaseAdmin } from '@/lib/supabase'
import type { FinancialState, Account, Debt, Recurring } from './types'

export async function buildFinancialState(userId: string): Promise<FinancialState> {
  const admin = supabaseAdmin()

  const sinceIso = new Date(Date.now() - 90 * 24 * 3600 * 1000).toISOString()
  const [accRes, debtRes, recRes, txRes, spendRes] = await Promise.all([
    admin.from('accounts' as any).select('id,user_id,class,balance,available,currency').eq('user_id', userId),
    admin.from('debts' as any).select('account_id,name,balance,apr,min_payment_method,min_payment_amount,opened_date,maturity_date,payment_frequency,term_months').eq('user_id', userId),
    // Canonical recurring table fields: amount_estimate (numeric), cadence (text), next_due_date (date), direction (txn_type)
    admin.from('recurring_transactions' as any).select('id,user_id,name,amount_estimate,cadence,next_due_date,direction').eq('user_id', userId),
    admin.from('transactions' as any).select('amount,occurred_at').eq('user_id', userId).gte('occurred_at', sinceIso),
    // Prefer monthly_spend_total view for expenses (3-month window) when available
    admin.from('monthly_spend_total' as any).select('month,outflow').eq('user_id', userId).order('month', { ascending: false }).limit(3)
  ])

  if (accRes.error) throw new Error(accRes.error.message)
  if (debtRes.error) throw new Error(debtRes.error.message)
  if (recRes.error) throw new Error(recRes.error.message)
  if (txRes.error) throw new Error(txRes.error.message)

  const accounts = (accRes.data || []) as unknown as Account[]
  const debts = (debtRes.data || []) as unknown as Debt[]
  // Normalize recurring shape to engine Recurring type
  const recurring = (recRes.data || []).map((r: any) => {
    const dir = String(r.direction || 'debit')
    const isIncome = ['credit', 'interest', 'dividend', 'refund'].includes(dir)
    const isDebtPayment = dir === 'payment'
    return {
      id: r.id,
      user_id: r.user_id,
      type: isIncome ? 'income' : 'expense',
      amount: Number(r.amount_estimate ?? 0) || 0,
      cadence: r.cadence || 'monthly',
      next_due_at: r.next_due_date ? new Date(r.next_due_date).toISOString() : null,
      name: r.name || null,
      direction: dir,
      is_debt_payment: isDebtPayment,
    }
  }) as unknown as Recurring[]

  // Derive monthly cashflow from recent transactions (90d window)
  let txMonthly: { income: number; expenses: number; net: number } | undefined
  try {
    const rows = (Array.isArray(txRes.data) ? txRes.data : []) as Array<{ amount?: number | null; occurred_at?: string | null; posted_at?: string | null }>
    if (rows.length > 0) {
      let incomeSum = 0
      let expenseSum = 0
      let minTs = Infinity
      let maxTs = -Infinity
      for (const raw of rows) {
        const amt = Number((raw as any)?.amount || 0)
        if (amt < 0) incomeSum += Math.abs(amt)
        else expenseSum += amt
        const occurred = (raw as any)?.occurred_at || (raw as any)?.posted_at
        const ts = occurred ? new Date(occurred).getTime() : NaN
        if (Number.isFinite(ts)) {
          if (ts < minTs) minTs = ts
          if (ts > maxTs) maxTs = ts
        }
      }
      if (minTs !== Infinity && maxTs !== -Infinity) {
        const days = Math.max(1, Math.round((maxTs - minTs) / (24 * 3600 * 1000)) || 1)
        const months = Math.max(1, Math.round(days / 30) || 1)
        const income = incomeSum / months
        const expenses = expenseSum / months
        txMonthly = { income, expenses, net: income - expenses }
      }
    }
  } catch {}

  // Override expenses using monthly_spend_total view if available (average last 3 months)
  try {
    const rows = (spendRes as any)?.data as Array<{ outflow: any }> | undefined
    if (rows && rows.length > 0) {
      const expensesAvg = rows.reduce((s, r) => s + Number((r as any).outflow || 0), 0) / rows.length
      if (txMonthly) {
        txMonthly = { income: Number(txMonthly.income || 0), expenses: expensesAvg, net: Number(txMonthly.income || 0) - expensesAvg }
      } else {
        txMonthly = { income: 0, expenses: expensesAvg, net: -expensesAvg }
      }
    }
  } catch {}

  return {
    userId,
    asOf: new Date().toISOString(),
    accounts,
    debts,
    recurring,
    txMonthly,
  }
}
