import type { FinancialState } from '@/lib/strategy/types'
import type { StrategyConfig } from '@/lib/strategy/config'
import type { ForecastAll } from '@/lib/strategy/forecast'
import { computeMinimumPayment } from '@/lib/finance/minimums'

type ScheduleItem = {
  date: string
  type: 'transfer' | 'payment' | 'borrow'
  from?: string | null
  to?: string | null
  amount: number
  note?: string
}

export type StrategySchedulePlan = {
  cycle: { start: string; end: string; frequency: string; start_day: number }
  items: ScheduleItem[]
}

function startOfCycle(now: Date, startDay: number) {
  const y = now.getUTCFullYear()
  const m = now.getUTCMonth()
  const today = now.getUTCDate()
  if (today <= startDay) {
    return new Date(Date.UTC(y, m, startDay, 0, 0, 0))
  }
  return new Date(Date.UTC(y, m + 1, Math.min(startDay, 28), 0, 0, 0))
}

function endOfCycle(start: Date, frequency: string) {
  if (frequency === 'weekly') return new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate() + 7))
  if (frequency === 'biweekly') return new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate() + 14))
  // monthly default
  return new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, start.getUTCDate()))
}

export function buildSchedule(state: FinancialState, cfg: StrategyConfig, fc: ForecastAll): StrategySchedulePlan {
  const now = new Date(state.asOf || new Date().toISOString())
  const startDay = Number(cfg?.routing_prefs?.cycle?.start_day ?? 1)
  const frequency = String(cfg?.routing_prefs?.cycle?.frequency || 'monthly')
  const start = startOfCycle(now, startDay)
  const end = endOfCycle(start, frequency)

  const items: ScheduleItem[] = []

  // Choose a source and destination for transfers
  const checking = (state.accounts || []).find((a: any) => (a.class || '').includes('depository')) || (state.accounts || [])[0] || null
  const activeVehicle = (cfg?.vehicle_prefs as any)?.active_vehicle || 'iul'
  const iulDest = 'Reserve account'

  // Use hybrid surplus if guardrail allows, otherwise 0
  const surplus = Number(fc?.explain?.surplus?.chosen || 0)
  const hybridZeroed = !!fc?.explain?.guardrail?.hybridExtraZeroed
  const effectiveSurplus = hybridZeroed ? 0 : surplus
  if (effectiveSurplus > 0 && activeVehicle === 'iul') {
    items.push({
      date: start.toISOString(),
      type: 'transfer',
      from: checking?.id || 'checking',
      to: iulDest,
      amount: Number(effectiveSurplus.toFixed(2)),
      note: 'Route surplus to reserve for monthly growth',
    })
  }

  // If borrowing for minimums is active, route minimums amount to the reserve before paying them
  const reserveVehicle = (cfg?.vehicle_prefs as any)?.iul
  const spread = Math.max(0, Number(reserveVehicle?.crediting_rate || 0) - Number(reserveVehicle?.borrow_rate || 0))
  const reserveActive = activeVehicle === 'iul' && !!(reserveVehicle?.enabled && reserveVehicle?.auto_route_income && spread >= Number(reserveVehicle?.spread_min || 0.05))

  const debtMinimums = (state.debts || []).map((d: any) => {
    const minRes = computeMinimumPayment({
      balance: Number(d.balance || 0),
      apr: Number(d.apr || 0),
      minPaymentMethod: String(d.min_payment_method || 'AMORTIZED_SCHEDULE'),
      minPaymentAmount: d.min_payment_amount ?? null,
      termMonths: d.term_months ?? null,
      paymentFrequency: (d.payment_frequency as any) || 'monthly',
      openedDate: d.opened_date,
      maturityDate: d.maturity_date,
    }, state.asOf)
    return { debt: d, minimumAmount: Number(minRes.amount || 0) }
  })

  if (reserveActive && reserveVehicle?.borrow_minimums) {
    const minSum = debtMinimums.reduce((s, entry) => s + entry.minimumAmount, 0)
    if (minSum > 0) {
      items.push({
        date: start.toISOString(),
        type: 'transfer',
        from: checking?.id || 'checking',
        to: iulDest,
        amount: Number(minSum.toFixed(2)),
        note: 'Route monthly minimums to reserve (borrow to pay)'
      })
    }
  }

  // Minimum debt payments: allocate on cycle start + 2 days as a heuristic since we lack specific due dates
  const payDate = new Date(start.getTime()); payDate.setUTCDate(start.getUTCDate() + 2)
  for (const { debt: d, minimumAmount } of debtMinimums) {
    const min = Math.max(0, Number(minimumAmount || 0))
    if (min <= 0) continue
    items.push({
      date: payDate.toISOString(),
      type: 'payment',
      from: checking?.id || 'checking',
      to: d.name || 'Debt',
      amount: Number(min.toFixed(2)),
      note: 'Minimum payment',
    })
    // If reserve borrowing for minimums is enabled and active, add a borrow line
    const reserveVehicle2 = cfg?.vehicle_prefs?.iul
    const spread2 = Math.max(0, Number(reserveVehicle2?.crediting_rate || 0) - Number(reserveVehicle2?.borrow_rate || 0))
    const reserveActive2 = activeVehicle === 'iul' && !!(reserveVehicle2?.enabled && reserveVehicle2?.auto_route_income && spread2 >= Number(reserveVehicle2?.spread_min || 0.05))
    if (reserveActive2 && reserveVehicle2?.borrow_minimums) {
      items.push({
        date: payDate.toISOString(),
        type: 'borrow',
        from: iulDest,
        to: d.name || 'Debt',
        amount: Number(min.toFixed(2)),
        note: 'Borrow from reserve to fund minimum',
      })
    }
  }

  // Non-debt recurring flows (income/expenses) are informational; we could include them in future.

  return {
    cycle: { start: start.toISOString(), end: end.toISOString(), frequency, start_day: startDay },
    items,
  }
}
