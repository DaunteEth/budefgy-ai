import type { FinancialState, StrategyEvaluation } from '@/lib/strategy/types'
import { computeMinimumPayment } from '@/lib/finance/minimums'

export function evaluateAvalanche(state: FinancialState): StrategyEvaluation {
  const enriched = (state.debts || []).map((d) => {
    const minRes = computeMinimumPayment({
      balance: Number(d.balance || 0),
      apr: Number(d.apr || 0),
      minPaymentMethod: String(d.min_payment_method || 'AMORTIZED_SCHEDULE'),
      minPaymentAmount: d.min_payment_amount ?? null,
      termMonths: d.term_months ?? null,
      paymentFrequency: (d.payment_frequency as any) || 'monthly',
      openedDate: d.opened_date,
      maturityDate: d.maturity_date,
    })
    return {
      account_id: d.account_id,
      balance: Number(d.balance || 0),
      apr: Number(d.apr || 0),
      min: minRes.amount,
    }
  })
  // Highest APR first
  const debtsSorted = enriched.sort((a, b) => Number(b.apr) - Number(a.apr))
  const monthlyMinimums = debtsSorted.reduce((s, x) => s + (Number.isFinite(x.min) ? x.min : 0), 0)
  return {
    strategy: 'avalanche',
    asOf: state.asOf,
    monthlyMinimums,
    debtsSorted,
    notes: ['Avalanche: prioritize highest APR for extra payments.']
  }
}
