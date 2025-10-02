'use client'

import { useMemo, useEffect, useState } from 'react'
import Link from 'next/link'
import {
  ArrowRight,
  Link2,
  RefreshCw,
  Sparkles,
  CreditCard,
  PiggyBank,
  Wallet2,
  Compass,
} from 'lucide-react'

import { useProgressMetrics } from '@/lib/hooks/metrics'
import { useAccounts } from '@/lib/hooks/accounts'
import { useAssets } from '@/lib/hooks/assets'
import { useDebts } from '@/lib/hooks/debts'
import { useRecurring } from '@/lib/hooks/recurring'
import { openPlaidLink } from '@/lib/plaid/link'

import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Badge,
} from '@/components/ui'
import {
  DashboardShell,
  DashboardHeader,
  DashboardSection,
  EmptyState,
} from '@/components/layout/dashboard-shell'
import { apiJson } from '@/lib/api'

const currency = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 0,
})

export default function DashboardIndex() {
  const { data: metrics, isLoading: metricsLoading } = useProgressMetrics()
  const { data: accounts } = useAccounts()
  const { data: assets } = useAssets()
  const { data: debts } = useDebts()
  const { data: recurring } = useRecurring()

  const hasPlaid = (accounts || []).some((a: any) => (a?.source || '') === 'plaid')

  const [forecast, setForecast] = useState<any | null>(null)
  const [forecastLoading, setForecastLoading] = useState<boolean>(false)
  useEffect(() => {
    let alive = true
    async function run() {
      try {
        setForecastLoading(true)
        const res = await apiJson<{ ok: boolean; data?: any; error?: string }>('' + '/api/strategy/summary')
        if (alive && res?.ok) setForecast(res.data)
      } catch {}
      finally { if (alive) setForecastLoading(false) }
    }
    run()
    return () => { alive = false }
  }, [])

  const summary = useMemo(() => {
    const totalAccounts = (accounts || []).reduce((sum, account) => sum + Number(account.balance ?? 0), 0)
    const totalAssets = (assets || []).reduce((sum, asset) => sum + Number(asset.value ?? 0), 0)
    const totalDebt = (debts || []).reduce((sum, debt) => sum + Number(debt.balance ?? 0), 0)
    const netWorth = totalAccounts + totalAssets - totalDebt

    const nextRecurring = [...(recurring || [])]
      .filter((item) => !!item.next_due_at)
      .sort((a, b) => new Date(a.next_due_at ?? '').getTime() - new Date(b.next_due_at ?? '').getTime())[0]

    return {
      totalAccounts,
      totalAssets,
      totalDebt,
      netWorth,
      upNext: nextRecurring,
    }
  }, [accounts, assets, debts, recurring])

  async function ensurePlaidScript() {
    if (typeof window === 'undefined') return
    if ((window as any).Plaid) return
    await new Promise((resolve, reject) => {
      const script = document.createElement('script')
      script.src = 'https://cdn.plaid.com/link/v2/stable/link-initialize.js'
      script.async = true
      script.onload = () => resolve(true)
      script.onerror = reject
      document.body.appendChild(script)
    })
  }

  async function connectPlaid() {
    try {
      await openPlaidLink({
        onSuccess: async () => {
          try {
            await apiJson('/api/plaid/sync', { method: 'POST' })
          } catch (e) {
            console.error('Resync after Plaid exchange failed', e)
            alert('Connected, but resync failed. You can retry from the Dashboard.')
          }
        },
      })
    } catch (error) {
      console.error('Plaid connect failed', error)
      alert('Unable to open Plaid Link. Please try again.')
    }
  }

  async function resyncPlaid() {
    try {
      await apiJson('/api/plaid/sync', { method: 'POST' })
    } catch (error) {
      console.error('Resync failed', error)
      alert('Resync failed. Please try again.')
    }
  }

  async function upgrade() {
    try {
      const res = await fetch('/api/stripe/checkout/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      })
      const data = await res.json()
      if (data.url) window.location.href = data.url
    } catch (error) {
      console.error('Checkout failed', error)
    }
  }

  async function manageBilling() {
    try {
      const res = await fetch('/api/stripe/portal', { method: 'POST' })
      const data = await res.json()
      if (data.url) window.location.href = data.url
    } catch (error) {
      console.error('Portal open failed', error)
    }
  }

  const navLinks = [
    { href: '/dashboard/accounts', label: 'Accounts', icon: Wallet2 },
    { href: '/dashboard/assets', label: 'Assets', icon: PiggyBank },
    { href: '/dashboard/debts', label: 'Debts', icon: CreditCard },
    { href: '/dashboard/recurring', label: 'Recurring', icon: RefreshCw },
    { href: '/dashboard/strategy', label: 'Strategy', icon: Compass },
    { href: '/dashboard/recommendations', label: 'Recommendations', icon: Sparkles },
  ]

  return (
    <DashboardShell>
      <DashboardHeader
        title="Dashboard"
        description="Monitor balances, obligations, and automation. Connect accounts to unlock live recommendations."
        actions={
          (accounts?.length ?? 0) > 0 ? (
            <div className="flex flex-wrap items-center gap-2">
              <Button onClick={connectPlaid} variant="default" className="gap-2">
                <Link2 className="h-4 w-4" />
                Connect bank
              </Button>
              <Button onClick={resyncPlaid} variant="outline" className="gap-2">
                <RefreshCw className="h-4 w-4" />
                Resync
              </Button>
            </div>
          ) : null
        }
      />

      {!hasPlaid && (
        <Card className="mb-6 border-amber-300 bg-amber-50 text-amber-900">
          <CardContent className="py-3 text-sm">
            You’re viewing local data. Connect a bank to unlock live transactions, signals, and recommendations.
            <div className="mt-2 flex flex-wrap gap-2">
              <Button asChild size="sm" variant="default"><Link href="/dashboard/accounts">Connect via Plaid</Link></Button>
              <Button asChild size="sm" variant="outline"><Link href="/dashboard/recurring">Add recurring</Link></Button>
            </div>
          </CardContent>
        </Card>
      )}

      {forecast && (
        <Card className="mb-6 bg-primary/5 border-primary/20">
          <CardHeader>
            <CardTitle className="text-sm">
              Debt freedom forecast — Hybrid {forecast.hybrid?.months} mo vs Avalanche {forecast.avalanche?.months} mo vs Minimums {forecast.minimums?.months} mo
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Est. total interest: Hybrid ${Number(forecast.hybrid?.totalInterest ?? 0).toFixed(2)}, Avalanche ${Number(forecast.avalanche?.totalInterest ?? 0).toFixed(2)}, Minimums ${Number(forecast.minimums?.totalInterest ?? 0).toFixed(2)}.
            <div className="mt-3">
              <Button asChild variant="outline" size="sm">
                <Link href="/dashboard/strategy">Review strategy</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
      {forecastLoading && (
        <div className="mb-6 text-xs text-muted-foreground">Computing strategy forecast…</div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2 bg-card/70">
          <CardHeader>
            <CardTitle className="flex items-center justify-between text-lg">
              Net worth snapshot
              <Badge variant="secondary" className="text-xs">
                experimental
              </Badge>
            </CardTitle>
            <CardDescription>
              Accounts + manually tracked assets minus debts. Sync accounts for precise telemetry.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Est. net worth</p>
                <p className="text-3xl font-semibold tracking-tight">
                  {currency.format(isFinite(summary.netWorth) ? summary.netWorth : 0)}
                </p>
              </div>
              <div className="grid grid-cols-2 gap-4 text-sm sm:text-right">
                <div>
                  <p className="text-muted-foreground">Liquid & investment accounts</p>
                  <p className="font-medium">{currency.format(summary.totalAccounts)}</p>
                </div>
                <div>
                  <p className="text-muted-foreground">Tracked assets</p>
                  <p className="font-medium">{currency.format(summary.totalAssets)}</p>
                </div>
                <div>
                  <p className="text-muted-foreground">Debt outstanding</p>
                  <p className="font-medium text-destructive">
                    {currency.format(summary.totalDebt)}
                  </p>
                </div>
                <div>
                  <p className="text-muted-foreground">Next recurring</p>
                  <p className="font-medium">
                    {summary.upNext
                      ? `${summary.upNext.name ?? summary.upNext.type} · ${summary.upNext.next_due_at ? new Date(summary.upNext.next_due_at).toLocaleDateString() : '-'}`
                      : 'None scheduled'}
                  </p>
                </div>
              </div>
            </div>

            <div className="rounded-lg border border-dashed border-border/60 p-4 text-sm text-muted-foreground">
              Add balances, assets, and liabilities to translate this gauge into an actionable runway. Budgefy automatically updates metrics after each sync.
            </div>
          </CardContent>
          <CardFooter className="flex flex-wrap gap-2 text-sm text-muted-foreground">
            <div className="flex items-center gap-2 rounded-md border border-border/60 px-3 py-1">
              <div className="h-2 w-2 rounded-full bg-primary" />
              Accounts • {currency.format(summary.totalAccounts)}
            </div>
            <div className="flex items-center gap-2 rounded-md border border-border/60 px-3 py-1">
              <div className="h-2 w-2 rounded-full bg-emerald-500" />
              Assets • {currency.format(summary.totalAssets)}
            </div>
            <div className="flex items-center gap-2 rounded-md border border-border/60 px-3 py-1">
              <div className="h-2 w-2 rounded-full bg-destructive" />
              Debts • {currency.format(summary.totalDebt)}
            </div>
          </CardFooter>
        </Card>

        <Card className="bg-card/70">
          <CardHeader>
            <CardTitle className="text-lg">Automation health</CardTitle>
            <CardDescription>
              Signals and recommendations update in near real time as transactions land.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Signals open</span>
                <span className="text-sm font-semibold">
                  {metrics?.signals.open ?? 0}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Signals resolved</span>
                <span className="text-sm font-semibold">
                  {metrics?.signals.resolved ?? 0}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Recommendations pending</span>
                <span className="text-sm font-semibold">
                  {metrics?.recommendations.pending ?? 0}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Recommendations completed</span>
                <span className="text-sm font-semibold">
                  {metrics?.recommendations.completed ?? 0}
                </span>
              </div>
            </div>

            {metricsLoading && (
              <p className="text-xs text-muted-foreground">Loading metrics…</p>
            )}

            <Button asChild variant="outline" className="w-full justify-center gap-2">
              <Link href="/dashboard/recommendations">
                Inspect recommendations
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
          </CardContent>
        </Card>
      </div>

      <DashboardSection
        title="Workspace shortcuts"
        description="Jump into detailed surfaces to reconcile data, update assumptions, or manage automation."
      >
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {navLinks.map((link) => {
            const Icon = link.icon
            return (
              <Link
                key={link.href}
                href={link.href}
                className="group flex items-start justify-between rounded-lg border border-border/70 bg-background px-4 py-3 text-sm shadow-sm transition hover:border-primary/60 hover:bg-primary/5"
              >
                <div className="space-y-1">
                  <p className="font-medium text-foreground">{link.label}</p>
                  <p className="text-xs text-muted-foreground">
                    {link.label === 'Accounts' && `${accounts?.length ?? 0} linked`}
                    {link.label === 'Assets' && `${assets?.length ?? 0} tracked`}
                    {link.label === 'Debts' && `${debts?.length ?? 0} obligations`}
                    {link.label === 'Recurring' && `${recurring?.length ?? 0} schedules`}
                    {link.label === 'Strategy' && 'Tune guardrails & buffers'}
                    {link.label === 'Recommendations' && 'Act on prioritized tasks'}
                  </p>
                </div>
                <Icon className="mt-1 h-4 w-4 text-muted-foreground transition group-hover:text-primary" />
              </Link>
            )
          })}
        </div>
      </DashboardSection>

      <DashboardSection
        title="Billing & automation"
        description="Upgrade for real-time syncing and proactive nudges. Manage billing directly from here."
      >
        <div className="grid gap-4 md:grid-cols-2">
          <Card className="bg-muted/20">
            <CardHeader>
              <CardTitle className="text-base">Upgrade experience</CardTitle>
              <CardDescription>
                Unlock unlimited Plaid syncs, proactive recommendations, and strategy presets.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm text-muted-foreground">
              <p>Forecast buffers, auto-categorize new transactions, and receive smart repayment nudges.</p>
              <p>No commitment—cancel anytime inside the billing portal.</p>
            </CardContent>
            <CardFooter className="gap-2">
              <Button onClick={upgrade}>Upgrade plan</Button>
              <Button onClick={manageBilling} variant="outline">
                Manage billing
              </Button>
            </CardFooter>
          </Card>

          <Card className="bg-muted/20">
            <CardHeader>
              <CardTitle className="text-base">Automation ledger</CardTitle>
              <CardDescription>
                Track recent sync & regeneration events to verify automation health.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Event</TableHead>
                    <TableHead className="text-right">Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  <TableRow>
                    <TableCell>Plaid sync</TableCell>
                    <TableCell className="text-right text-xs text-muted-foreground">
                      Triggered manually
                    </TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell>Recommendations</TableCell>
                    <TableCell className="text-right text-xs text-muted-foreground">
                      Regenerates after data changes
                    </TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell>Metrics</TableCell>
                    <TableCell className="text-right text-xs text-muted-foreground">
                      Cached 60s via Redis
                    </TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </div>
      </DashboardSection>

      {!accounts?.length && !assets?.length && !debts?.length ? (
        <EmptyState
          title="Connect a data source"
          description="Link a bank account or add an asset to unlock personalized recommendations."
          action={
            <Button onClick={connectPlaid} className="gap-2">
              <Link2 className="h-4 w-4" />
              Launch Plaid Link
            </Button>
          }
        />
      ) : null}
    </DashboardShell>
  )
}
