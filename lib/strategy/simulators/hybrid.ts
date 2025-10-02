import type { FinancialState, StrategyEvaluation } from '@/lib/strategy/types'
import type { StrategyConfig } from '@/lib/strategy/config'
import { computeMinimumPayment } from '@/lib/finance/minimums'

// Hybrid: APR-first ordering + optional reserve yield routing notes from StrategyConfig
export function evaluateHybrid(state: FinancialState, cfg?: StrategyConfig): StrategyEvaluation {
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
  const debtsSorted = enriched.sort((a, b) => Number(b.apr) - Number(a.apr))
  const monthlyMinimums = debtsSorted.reduce((s, x) => s + (Number.isFinite(x.min) ? x.min : 0), 0)
  const notes: string[] = ['Hybrid: APR-first ordering']
  try {
    const iul = cfg?.vehicle_prefs?.iul
    if (iul?.enabled) {
      const credit = Number(iul.crediting_rate ?? 0)
      const borrow = Number(iul.borrow_rate ?? 0)
      const spread = credit - borrow
      const auto = iul.auto_route_income ? 'reserve routing enabled' : 'reserve routing disabled'
      notes.push(`Reserve configured: credit ${(credit*100).toFixed(1)}% vs borrow ${(borrow*100).toFixed(1)}% (spread ${(spread*100).toFixed(1)}%), ${auto}`)
    }
  } catch {}
  return {
    strategy: 'hybrid',
    asOf: state.asOf,
    monthlyMinimums,
    debtsSorted,
    notes,
  }
}
