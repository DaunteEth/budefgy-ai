import type { FinancialState } from '@/lib/strategy/types'
import type { StrategyConfig } from '@/lib/strategy/config'
import { computeMinimumPayment } from '@/lib/finance/minimums'

export type ForecastResult = {
  months: number
  totalInterest: number
  monthlyMinimums: number
  principalStart: number
  totalPaid: number
  reserve?: {
    balance: number
    borrowedOutstanding: number
    borrowedTotal?: number
    borrowedPeak?: number
    borrowInterest: number
    netGain?: number
    repayMonths?: number
    routedForMinimums?: number
    borrowedForMinimums?: number
  }
}
export type ForecastAll = {
  minimums: ForecastResult
  avalanche: ForecastResult
  hybrid: ForecastResult
  explain?: {
    surplus: { tx?: number; recurringMinusMinimums: number; chosen: number }
    guardrail?: { bufferTarget?: number; available?: number; hybridExtraZeroed?: boolean }
    cashflow?: {
      txMonthly?: { income: number; expenses: number; net: number } | undefined
      recurring: { income: number; expenses: number; net: number }
    }
  }
}

const EPS = 0.01

function cadenceToMonthly(cad: string): number {
  const c = (cad || '').toLowerCase()
  if (c === 'weekly') return 4
  if (c === 'biweekly' || c === 'bi-weekly') return 2
  if (c === 'semi_monthly' || c === 'semimonthly') return 2
  if (c === 'quarterly') return 1/3
  if (c === 'annual' || c === 'yearly') return 1/12
  return 1
}

function estimateNetRecurringMonthly(state: FinancialState): { income: number; expenses: number; net: number } {
  let income = 0, expenses = 0
  for (const r of state.recurring || []) {
    // Ignore debt-payment recurring items when computing surplus; debt servicing is handled in debt simulation
    if ((r as any).is_debt_payment) continue
    const m = cadenceToMonthly(r.cadence)
    const amt = Number(r.amount || 0) * m
    if (String(r.type) === 'income') income += amt
    else expenses += amt
  }
  return { income, expenses, net: income - expenses }
}

function sumAvailableCash(state: FinancialState): number {
  // Wrap nullish-coalescing in parens before using logical OR to satisfy SWC/compiler precedence rules
  return (state.accounts || []).reduce((s, a: any) => s + Number((a.available ?? a.balance ?? 0) || 0), 0)
}

function enrichDebts(state: FinancialState) {
  return (state.debts || []).map(d => {
    const minRes = computeMinimumPayment({
      balance: Number(d.balance||0), apr: Number(d.apr||0),
      minPaymentMethod: String(d.min_payment_method || 'AMORTIZED_SCHEDULE'),
      minPaymentAmount: d.min_payment_amount ?? null,
      termMonths: d.term_months ?? null,
      paymentFrequency: (d.payment_frequency as any) || 'monthly',
      openedDate: d.opened_date, maturityDate: d.maturity_date,
    })
    return { balance: Number(d.balance||0), apr: Number(d.apr||0), min: Number(minRes.amount||0) }
  })
}

function simulate(debts: { balance: number; apr: number; min: number }[], extraBudget: number, ordering: 'min'|'apr'): ForecastResult {
  const ds = debts.map(d => ({ ...d }))
  const monthlyMinimums = ds.reduce((s, d) => s + (Number.isFinite(d.min) ? d.min : 0), 0)
  const principalStart = debts.reduce((s, d) => s + Math.max(0, Number(d.balance || 0)), 0)
  let totalInterest = 0
  let months = 0
  // Guard against non-amortizing minimums (interest >= min)
  const maxMonths = 300 // 25 years cap to prevent infinite loops

  while (months < maxMonths) {
    // If all paid
    if (ds.every(d => d.balance <= EPS)) break

    // Allocate minimums
    let budget = extraBudget

    // Order debts per strategy
    const ordered = ds
      .map((d, idx) => ({ ...d, idx }))
      .sort((a, b) => ordering === 'apr' ? (b.apr - a.apr) : (a.balance - b.balance))
    // Note: for 'min', we still want a stable order (smallest balance first) if used in future

    // Pay interest then principal
    for (const item of ordered) {
      const d = ds[item.idx]
      if (d.balance <= EPS) continue
      const interest = d.balance * (d.apr / 12)
      totalInterest += interest
      let pay = d.min
      // If min doesn't even cover interest, force at least interest+EPS to ensure progress
      if (pay <= interest + 0.001) pay = interest + 0.01
      let principal = pay - interest
      if (principal > d.balance) principal = d.balance
      d.balance = Math.max(0, d.balance - principal)
    }

    // Distribute extra budget to target account (APR-first for avalanche/hybrid)
    const targets = ordered.filter(o => ds[o.idx].balance > EPS)
    if (targets.length && budget > 0) {
      const t = targets[0]
      const d = ds[t.idx]
      const extraInterest = d.balance * (d.apr / 12)
      // Extra payment goes entirely to principal this month
      let extraPrincipal = budget
      if (extraPrincipal > d.balance) extraPrincipal = d.balance
      d.balance = Math.max(0, d.balance - extraPrincipal)
      budget = 0
      // interest from extra already accounted for this month; future months reflect reduced balance
    }

    months += 1

    // Safety: if no balances reduce meaningfully across month, break
    if (months > 24) {
      const active = ds.filter(d => d.balance > EPS)
      if (active.length && active.every(d => d.min <= d.balance * (d.apr/12) + 0.01) && extraBudget <= 0) {
        // Non-amortizing
        months = maxMonths
        break
      }
    }
  }

  if (months >= maxMonths) {
    // Non-amortizing; cap months and report interest so far
    const interestRounded = Number(totalInterest.toFixed(2))
    return { months: maxMonths, totalInterest: interestRounded, monthlyMinimums, principalStart, totalPaid: Number((principalStart + interestRounded).toFixed(2)) }
  }
  const interestRounded = Number(totalInterest.toFixed(2))
  return {
    months,
    totalInterest: interestRounded,
    monthlyMinimums,
    principalStart,
    totalPaid: Number((principalStart + interestRounded).toFixed(2)),
  }
}

function simulateHybrid(debts: { balance: number; apr: number; min: number }[], extraBudget: number, cfg: StrategyConfig): ForecastResult {
  const ds = debts.map(d => ({ ...d }))
  const monthlyMinimums = ds.reduce((s, d) => s + (Number.isFinite(d.min) ? d.min : 0), 0)
  const principalStart = debts.reduce((s, d) => s + Math.max(0, Number(d.balance || 0)), 0)
  let totalInterest = 0
  let months = 0
  const maxMonths = 300

  // Reserve tracking (configured under the legacy vehicle_prefs.iul fields)
  const isReserveSelected = (cfg?.vehicle_prefs?.active_vehicle || 'none') === 'iul'
  const reserveConfig = cfg?.vehicle_prefs?.iul
  const reserveEnabled = isReserveSelected && !!reserveConfig?.enabled
  const autoRoute = reserveEnabled && !!reserveConfig?.auto_route_income
  const borrowMinimums = !!reserveConfig?.borrow_minimums
  const credit = Number(reserveConfig?.crediting_rate ?? 0)
  const borrow = Number(reserveConfig?.borrow_rate ?? 0)
  const minSpread = Number(reserveConfig?.spread_min ?? 0.05)
  const leverageRatio = Math.max(0, Number(reserveConfig?.max_monthly_leverage_ratio ?? 1.0))
  const spread = Math.max(0, credit - borrow)
  const reserveActive = reserveEnabled && autoRoute && spread >= minSpread
  // If the reserve is not active for routing/borrowing, hybrid behaves like avalanche with the given surplus
  if (!reserveActive) {
    const base = simulate(ds, extraBudget, 'apr')
    return { ...base }
  }
  let reserveBalance = 0
  let reserveBorrowed = 0
  let borrowInterestTotal = 0
  let routedMinTotal = 0
  let borrowedMinTotal = 0
  let totalBorrowed = 0
  let peakBorrowed = 0

  while (months < maxMonths) {
    if (ds.every(d => d.balance <= EPS)) break

    // Route cash to the reserve before making payments
    if (reserveActive) {
      const cycleMinimums = ds.filter(d => d.balance > EPS).reduce((s, d) => s + (Number.isFinite(d.min) ? d.min : 0), 0)
      if (borrowMinimums && cycleMinimums > 0) {
        reserveBalance += cycleMinimums
        routedMinTotal += cycleMinimums
      }
      if (extraBudget > 0) reserveBalance += extraBudget
      if (reserveBalance > 0 && credit > 0) reserveBalance += reserveBalance * (credit / 12)
    }

    // Allocate minimums with interest accrual; optionally borrow against the reserve to fund minimums
    const ordered = ds.map((d, idx) => ({ ...d, idx })).sort((a, b) => (b.apr - a.apr))
    for (const item of ordered) {
      const d = ds[item.idx]
      if (d.balance <= EPS) continue
      const interest = d.balance * (d.apr / 12)
      totalInterest += interest
      let pay = d.min
      if (pay <= interest + 0.001) pay = interest + 0.01
      // If configured, borrow from the reserve to fund minimums as well
      if (reserveActive && borrowMinimums && reserveEnabled && pay > 0) {
        const needed = Math.max(0, pay)
        const availableBorrow = Math.max(0, reserveBalance - reserveBorrowed)
        const borrowAmt = Math.min(needed, availableBorrow)
        if (borrowAmt > 0) {
          reserveBorrowed += borrowAmt
          borrowedMinTotal += borrowAmt
          totalBorrowed += borrowAmt
          if (reserveBorrowed > peakBorrowed) peakBorrowed = reserveBorrowed
        }
        // Accrue borrow interest monthly on outstanding borrowed amount
        if (reserveBorrowed > 0 && borrow > 0) borrowInterestTotal += reserveBorrowed * (borrow / 12)
      }
      let principal = pay - interest
      if (principal > d.balance) principal = d.balance
      d.balance = Math.max(0, d.balance - principal)
    }

    // Borrow from the reserve to add on top of surplus; cap by available collateral and leverage ratio
    let budget = extraBudget
    if (reserveEnabled) {
      const availableBorrow = Math.max(0, reserveBalance - reserveBorrowed)
      const cap = Math.max(0, extraBudget * leverageRatio)
      const borrowAmt = Math.min(availableBorrow, cap)
      if (borrowAmt > 0) {
        reserveBorrowed += borrowAmt
        budget += borrowAmt
        totalBorrowed += borrowAmt
        if (reserveBorrowed > peakBorrowed) peakBorrowed = reserveBorrowed
      }
      // Accrue borrow interest on outstanding balance
      if (reserveBorrowed > 0 && borrow > 0) borrowInterestTotal += reserveBorrowed * (borrow / 12)
    }

    // Apply extra budget avalanche-style
    const targets = ds
      .map((d, idx) => ({ ...d, idx }))
      .filter(t => t.balance > EPS)
      .sort((a, b) => (b.apr - a.apr))

    if (targets.length && budget > 0) {
      const t = targets[0]
      const d = ds[t.idx]
      let extraPrincipal = budget
      if (extraPrincipal > d.balance) extraPrincipal = d.balance
      d.balance = Math.max(0, d.balance - extraPrincipal)
      budget = 0
    }

    months += 1

    if (months > 24) {
      const active = ds.filter(d => d.balance > EPS)
      if (active.length && active.every(d => d.min <= d.balance * (d.apr/12) + 0.01) && extraBudget <= 0) {
        months = maxMonths
        break
      }
    }
  }

  // After debts are paid, simulate a repayment phase to converge borrow interest if any outstanding borrow exists.
  let repayMonths = 0
  if (reserveActive && reserveBorrowed > EPS && extraBudget > 0) {
    // Repay using the same surplus budget while applying crediting and borrow interest
    while (reserveBorrowed > EPS && repayMonths < 120) {
      // Apply monthly crediting to the reserve balance
      if (reserveBalance > 0 && credit > 0) reserveBalance += reserveBalance * (credit / 12)
      // Accrue borrow interest
      if (reserveBorrowed > 0 && borrow > 0) borrowInterestTotal += reserveBorrowed * (borrow / 12)
      // Repay borrowed using surplus
      const pay = Math.min(extraBudget, reserveBorrowed)
      reserveBorrowed = Math.max(0, reserveBorrowed - pay)
      repayMonths += 1
    }
  }

  const result: ForecastResult = {
    months: months >= maxMonths ? maxMonths : months,
    totalInterest: Number((totalInterest + borrowInterestTotal).toFixed(2)),
    monthlyMinimums,
    principalStart,
    reserve: {
      balance: Number(reserveBalance.toFixed(2)),
      borrowedOutstanding: Number(reserveBorrowed.toFixed(2)),
      borrowedTotal: totalBorrowed ? Number(totalBorrowed.toFixed(2)) : undefined,
      borrowedPeak: peakBorrowed ? Number(peakBorrowed.toFixed(2)) : undefined,
      borrowInterest: Number(borrowInterestTotal.toFixed(2)),
      netGain: Number((reserveBalance - reserveBorrowed - borrowInterestTotal).toFixed(2)),
      repayMonths: repayMonths || undefined,
      routedForMinimums: routedMinTotal ? Number(routedMinTotal.toFixed(2)) : undefined,
      borrowedForMinimums: borrowedMinTotal ? Number(borrowedMinTotal.toFixed(2)) : undefined,
    }
  }
  return {
    ...result,
    totalPaid: Number((principalStart + result.totalInterest).toFixed(2)),
  }
}

export function forecastAll(state: FinancialState, cfg: StrategyConfig): ForecastAll {
  const debts = enrichDebts(state)
  const tx = (state as any).txMonthly as { income: number; expenses: number; net: number } | undefined
  const recurringNet = estimateNetRecurringMonthly(state)
  const monthlyMinimums = debts.reduce((s, d) => s + (Number.isFinite(d.min) ? d.min : 0), 0)
  // Surplus (extra budget beyond minimums):
  // - Prefer transaction-derived net when reliable
  // - Fallback to recurring-derived net minus minimums
  // - Choose the max positive candidate to avoid falsely zero extra when tx history is sparse
  const candidates: number[] = []
  if (tx && Number.isFinite(tx.net)) candidates.push(Number(tx.net || 0))
  candidates.push(Number(recurringNet.net || 0) - monthlyMinimums)
  let extra = Math.max(0, ...candidates)

  // Guardrail moved to hybrid logic so avalanche always benefits from surplus

  // Base strategies
  const minimums = simulate(debts, 0, 'apr')
  const avalanche = simulate(debts, extra, 'apr')

  // Hybrid via simulateHybrid: respects buffer guardrail and reserve routing/borrowing inside the simulation
  let hybridExtra = extra
  let guardrail: { bufferTarget?: number; available?: number; hybridExtraZeroed?: boolean } | undefined
  try {
    const available = sumAvailableCash(state)
    const bufferTarget = Number(cfg?.risk_guardrails?.buffer_target ?? 1000)
    if (available < bufferTarget) hybridExtra = 0
    guardrail = { bufferTarget, available, hybridExtraZeroed: available < bufferTarget }
  } catch {}

  const hybrid = simulateHybrid(debts, hybridExtra, cfg)

  return {
    minimums,
    avalanche,
    hybrid,
    explain: {
      surplus: { tx: tx?.net, recurringMinusMinimums: Number(recurringNet.net || 0) - monthlyMinimums, chosen: extra },
      guardrail,
      cashflow: { txMonthly: tx, recurring: recurringNet },
    }
  }
}
