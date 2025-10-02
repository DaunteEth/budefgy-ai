'use client'
import React from 'react'
import { useUser } from '@/lib/hooks/useUser'
import { useStrategySummary } from '@/lib/hooks/strategy'

function fmtMonths(m: number) {
  return m >= 600 ? '50+ yrs' : `${m} mo`
}
function money(n: number, digits = 0) {
  const amount = Number.isFinite(n) ? n : 0
  return amount.toLocaleString('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })
}

function pct(n: number) {
  if (!Number.isFinite(n)) return '—'
  return `${(n * 100).toFixed(1)}%`
}

function StrategyCTA() {
  const { user } = useUser()
  const uid = user?.id || null
  const { data, isLoading, error } = useStrategySummary(uid)

  if (!uid) return null
  if (isLoading) return (
    <div className="rounded-lg border bg-card p-4 text-sm text-muted-foreground">Calculating your payoff forecast…</div>
  )
  if (error || !data) return null
  const min = data.minimums
  const aval = data.avalanche
  const hyb = data.hybrid
  const reserve = hyb.reserve
  const cf = (data as any)?.explain?.cashflow as { txMonthly?: { income: number; expenses: number; net: number }, recurring: { income: number; expenses: number; net: number } } | undefined
  const monthly = cf?.txMonthly || cf?.recurring

  const monthsSavedAvalanche = Math.max(0, min.months - aval.months)
  const monthsSavedHybrid = Math.max(0, aval.months - hyb.months)
  const interestSavedAvalanche = Math.max(0, min.totalInterest - aval.totalInterest)
  const interestSavedHybrid = Math.max(0, aval.totalInterest - hyb.totalInterest)
  const principal = min.principalStart
  const interestShareMin = min.totalPaid > 0 ? min.totalInterest / min.totalPaid : 0
  const interestShareAvalanche = aval.totalPaid > 0 ? aval.totalInterest / aval.totalPaid : 0
  const interestShareHybrid = hyb.totalPaid > 0 ? hyb.totalInterest / hyb.totalPaid : 0
  const reserveBorrowed = reserve?.borrowedOutstanding ?? 0
  const reserveTotal = reserve?.borrowedTotal ?? 0
  const reservePeak = reserve?.borrowedPeak ?? reserveBorrowed ?? 0
  const reserveCost = reserve?.borrowInterest ?? 0
  const reserveNet = reserve?.netGain ?? 0
  const reserveMinimums = reserve?.borrowedForMinimums ?? 0
  const reserveRoutedMinimums = reserve?.routedForMinimums ?? 0
  const showReserveDetails = Boolean(
    reserve && (
      Math.abs(reserve.balance ?? 0) > 0.01 ||
      Math.abs(reserveBorrowed) > 0.01 ||
      Math.abs(reserveTotal) > 0.01 ||
      Math.abs(reservePeak) > 0.01 ||
      Math.abs(reserveCost) > 0.01 ||
      Math.abs(reserveNet) > 0.01 ||
      Math.abs(reserveMinimums) > 0.01 ||
      Math.abs(reserveRoutedMinimums) > 0.01
    )
  )

  return (
    <div className="rounded-xl border bg-gradient-to-br from-muted/40 to-background p-4 md:p-5 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold">Your payoff forecast</h3>
          <p className="text-sm text-muted-foreground">Compare how long each path takes and how the reserve speeds things up.</p>
        </div>
        <a href="/dashboard/strategy" className="inline-flex items-center gap-2 rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:opacity-95">
          Improve Plan
          <span aria-hidden>→</span>
        </a>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
        <div className="rounded-lg border border-muted/60 bg-muted/30 p-3">
          <div className="text-xs uppercase tracking-wide text-muted-foreground">Minimum payments</div>
          <div className="mt-1 text-lg font-semibold text-muted-foreground">{fmtMonths(min.months)}</div>
          <div className="mt-2 space-y-1 text-sm text-muted-foreground">
            <p><span className="font-medium text-foreground/80">Interest</span> {money(min.totalInterest)}</p>
            <p><span className="font-medium text-foreground/80">Total paid</span> {money(min.totalPaid)}</p>
            <p><span className="font-medium text-foreground/80">Interest share</span> {pct(interestShareMin)}</p>
          </div>
        </div>
        <div className="rounded-lg border border-blue-500/40 bg-blue-500/10 p-3">
          <div className="text-xs uppercase tracking-wide text-blue-700">Avalanche focus</div>
          <div className="mt-1 text-lg font-semibold text-blue-900">{fmtMonths(aval.months)}</div>
          <div className="mt-2 space-y-1 text-sm text-blue-900/90">
            <p><span className="font-medium">Interest</span> {money(aval.totalInterest)} ({money(interestSavedAvalanche)} saved)</p>
            <p><span className="font-medium">Total paid</span> {money(aval.totalPaid)}</p>
            <p><span className="font-medium">Interest share</span> {pct(interestShareAvalanche)}</p>
          </div>
        </div>
        <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3">
          <div className="text-xs uppercase tracking-wide text-emerald-700">Hybrid guidance</div>
          <div className="mt-1 text-lg font-semibold text-emerald-900">{fmtMonths(hyb.months)}</div>
          <div className="mt-2 space-y-1 text-sm text-emerald-900/90">
            <p><span className="font-medium">Interest</span> {money(hyb.totalInterest)} ({money(interestSavedHybrid)} past Avalanche)</p>
            <p><span className="font-medium">Total paid</span> {money(hyb.totalPaid)}</p>
            <p><span className="font-medium">Interest share</span> {pct(interestShareHybrid)}</p>
          </div>
          {showReserveDetails && reserve ? (
            <div className="mt-2 space-y-1 text-xs text-muted-foreground">
              <div>Reserve balance {money(reserve.balance)} · outstanding {money(reserveBorrowed)}</div>
              {reserveTotal ? <div>Borrowed so far {money(reserveTotal)} · peak {money(reservePeak)}</div> : null}
              <div>Carry cost {money(reserveCost, 2)} · net gain {money(reserveNet, 2)}</div>
              {reserveMinimums ? (
                <div>Minimums routed {money(reserveRoutedMinimums)} · borrowed {money(reserveMinimums)}</div>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>

      <div className="mt-3 text-xs text-muted-foreground">
        <p className="font-medium text-foreground/80">Outstanding principal modeled {money(principal)}</p>
        {monthly ? (
          <span>Monthly cashflow · Income {money(monthly.income)} · Expenses {money(monthly.expenses)} · Surplus {money(monthly.net)}</span>
        ) : null}
      </div>

      <div className="mt-4 text-xs text-muted-foreground">Forecasts blend recent transactions with your configured schedule. Hybrid keeps the buffer intact and pushes surplus through the reserve before targeting debts.</div>
      <div className="mt-3 space-y-1 text-xs text-muted-foreground">
        <p><span className="font-medium text-foreground">Minimums</span> – pays only the statement minimums, so debt lingers longest.</p>
        <p><span className="font-medium text-foreground">Avalanche</span> – throws every extra dollar at the highest APR account to cut interest.</p>
        <p><span className="font-medium text-foreground">Hybrid</span> – protects your buffer, grows the reserve, then borrows against it to accelerate payoff.</p>
      </div>
    </div>
  )
}

export { StrategyCTA }
export default StrategyCTA
