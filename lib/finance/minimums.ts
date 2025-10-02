/* Minimal debt minimum payment helper with monthly-equivalent normalization */

export type DebtInput = {
  balance: number
  apr: number // APR as decimal, e.g. 0.199 for 19.9%
  minPaymentMethod: string // e.g. FIXED | PERCENT_OF_BALANCE | INTEREST_ONLY | INTEREST_PLUS_PERCENT | AMORTIZED_SCHEDULE
  minPaymentAmount?: number | null // for FIXED or percent value for percent-based methods
  termMonths?: number | null
  paymentFrequency?: string | null // e.g. monthly, biweekly, weekly, semi_monthly, quarterly, annual
  openedDate?: string | null
  maturityDate?: string | null
}

export type MinimumResult = {
  period: 'monthly'
  amount: number
  breakdown: { interest: number; principal: number }
}

function ppyFromFrequency(freq?: string | null): number {
  const f = (freq || '').toLowerCase()
  if (f === 'weekly') return 52
  if (f === 'biweekly' || f === 'bi-weekly') return 26
  if (f === 'semi_monthly' || f === 'semimonthly') return 24
  if (f === 'quarterly') return 4
  if (f === 'annual' || f === 'yearly') return 1
  return 12 // default monthly
}

function monthsBetween(nowIso: string, laterIso: string): number {
  const now = new Date(nowIso)
  const later = new Date(laterIso)
  const years = later.getFullYear() - now.getFullYear()
  const months = later.getMonth() - now.getMonth()
  const total = years * 12 + months
  return Math.max(total, 0)
}
function round2(n: number) { return Math.round((n + Number.EPSILON) * 100) / 100 }
const MIN_PAYMENT_FLOOR = 25

function percentFromArg(v?: number | null): number {
  if (v == null) return 0
  return v > 1 ? v / 100 : v
}

function deriveRemainingMonths(input: DebtInput, nowIso: string): number {
  if (typeof input.termMonths === 'number' && input.termMonths > 0) return input.termMonths
  if (input.maturityDate) return Math.max(monthsBetween(nowIso, input.maturityDate), 1)
  // sensible default if nothing provided
  return 60
}

function amortizedPaymentPerPeriod(balance: number, apr: number, periods: number, ppy: number): number {
  if (periods <= 0) return balance
  if (apr <= 0) return balance / periods
  const r = apr / ppy
  const denom = 1 - Math.pow(1 + r, -periods)
  if (denom === 0) return balance / periods
  return (balance * r) / denom
}

function normalizePeriodicToMonthly(perPeriod: number, ppy: number): number {
  return perPeriod * (ppy / 12)
}
export function computeMinimumPayment(input: DebtInput, nowIso: string = new Date().toISOString()): MinimumResult {
  const ppy = ppyFromFrequency(input.paymentFrequency)
  const monthlyInterest = input.balance * (input.apr / 12)

  const method = (input.minPaymentMethod || '').toUpperCase()
  let monthlyAmount = 0

  if (method === 'FIXED') {
    const perPeriod = Math.max(0, input.minPaymentAmount ?? 0)
    monthlyAmount = ppy === 12 ? perPeriod : normalizePeriodicToMonthly(perPeriod, ppy)
  } else if (method === 'PERCENT_OF_BALANCE') {
    const pct = percentFromArg(input.minPaymentAmount)
    monthlyAmount = input.balance * pct
  } else if (method === 'INTEREST_ONLY') {
    monthlyAmount = monthlyInterest
  } else if (method === 'INTEREST_PLUS_PERCENT') {
    const pct = percentFromArg(input.minPaymentAmount)
    monthlyAmount = monthlyInterest + input.balance * pct
  } else if (method === 'AMORTIZED_SCHEDULE') {
    const months = Math.max(1, deriveRemainingMonths(input, nowIso))
    const periods = Math.max(1, Math.round((months / 12) * ppy))
    const perPeriod = amortizedPaymentPerPeriod(input.balance, input.apr, periods, ppy)
    monthlyAmount = normalizePeriodicToMonthly(perPeriod, ppy)
  } else {
    // Fallback: attempt amortization if term known, else interest + 1% principal
    const months = Math.max(1, deriveRemainingMonths(input, nowIso))
    const periods = Math.max(1, Math.round((months / 12) * ppy))
    const perPeriod = amortizedPaymentPerPeriod(input.balance, input.apr, periods, ppy)
    monthlyAmount = normalizePeriodicToMonthly(perPeriod, ppy)
  }

  const rawAmount = Math.max(0, round2(monthlyAmount))
  const amount = input.balance > 0 && rawAmount > 0 ? Math.max(MIN_PAYMENT_FLOOR, rawAmount) : rawAmount
  const interest = round2(monthlyInterest)
  const principal = round2(Math.max(amount - interest, 0))
  return { period: 'monthly', amount, breakdown: { interest, principal } }
}
