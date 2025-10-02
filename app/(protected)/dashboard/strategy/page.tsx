'use client'

import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'

import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
} from '@/components/ui'
import {
  DashboardHeader,
  DashboardSection,
  DashboardShell,
} from '@/components/layout/dashboard-shell'
import strategyHooks from '@/lib/hooks/strategy'
import { useUser } from '@/lib/hooks/useUser'
import type { StrategyConfig } from '@/lib/strategy/config'
const { useStrategyConfig, useSaveStrategyConfig } = strategyHooks

function formatCurrency(value?: number, fraction = 0) {
  const amount = Number.isFinite(Number(value)) ? Number(value) : 0
  return amount.toLocaleString('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: fraction,
    maximumFractionDigits: fraction,
  })
}

const schema = z.object({
  routing_prefs: z.object({
    strategy: z.enum(['hybrid', 'avalanche', 'minimums']),
    soon_window_days: z.number().int().min(1).max(60),
    cycle: z.object({
      start_day: z.number().int().min(1).max(28),
      frequency: z.enum(['monthly', 'biweekly', 'weekly']),
    }),
  }),
  risk_guardrails: z.object({
    buffer_target: z.number().min(0).max(1_000_000),
    high_apr_threshold: z.number().min(0).max(1),
  }),
  vehicle_prefs: z.object({
    use_yield_sweeps: z.boolean(),
    active_vehicle: z.enum(['none','iul']).default('iul').optional(),
    iul: z
      .object({
        enabled: z.boolean(),
        crediting_rate: z.number().min(0).max(1),
        borrow_rate: z.number().min(0).max(1),
        auto_route_income: z.boolean(),
        spread_min: z.number().min(0).max(1),
        borrow_minimums: z.boolean().default(false),
        max_monthly_leverage_ratio: z.number().min(0).max(10).default(1),
      })
      .optional(),
  }),
})

function RegenerateButton() {
  const [state, setState] = useState<'idle' | 'running' | 'ok' | 'err'>('idle')
  async function run() {
    try {
      setState('running')
      const res = await fetch('/api/recommendations/generate', { method: 'POST' })
      const body = await res.json()
      if (!res.ok || !body?.ok) throw new Error(body?.error || 'Failed')
      setState('ok')
      setTimeout(() => setState('idle'), 1500)
    } catch {
      setState('err')
      setTimeout(() => setState('idle'), 2000)
    }
  }
  return (
    <Button type="button" variant="outline" onClick={run} disabled={state === 'running'}>
      {state === 'running'
        ? 'Regenerating…'
        : state === 'ok'
          ? 'Regenerated'
          : state === 'err'
            ? 'Failed'
            : 'Regenerate now'}
    </Button>
  )
}

export default function StrategyPage() {
  const { userId } = useUser()
  const { data, isLoading, error } = useStrategyConfig()
  const save = useSaveStrategyConfig()
  const summary = strategyHooks.useStrategySummary(userId)
  const schedule = strategyHooks.useStrategySchedule(userId)
  const summaryData = summary.data
  const reserveSummary = summaryData?.hybrid?.reserve

  const form = useForm<StrategyConfig>({
    resolver: zodResolver(schema),
    defaultValues: data,
    mode: 'onChange',
  })

  useEffect(() => {
    if (data) form.reset(data)
  }, [data, form])

  async function onSubmit(values: StrategyConfig) {
    await save.mutateAsync(values)
  }

  if (isLoading) {
    return <div className="p-4 text-sm text-muted-foreground">Loading strategy…</div>
  }

  if (error) {
    return <div className="p-4 text-sm text-destructive">Failed to load strategy.</div>
  }

  return (
    <DashboardShell>
      <DashboardHeader
        title="Strategy configuration"
        description="Adjust guardrails and routing preferences to tell Budgefy how to deploy extra dollars."
      />

      <div className="mb-4 rounded-md border p-3 text-sm">
        {summary.isLoading ? (
          <div className="text-muted-foreground">Estimating surplus…</div>
        ) : summary.error ? null : summaryData ? (
          <div className="flex flex-wrap items-center gap-3">
            <div>
              <span className="text-muted-foreground">Estimated surplus this cycle:</span>{' '}
              <span className="font-medium">{formatCurrency(summaryData.explain?.surplus?.chosen || 0)}</span>
            </div>
            <div className="text-xs text-muted-foreground">
              Hybrid payoff {summaryData.hybrid.months} mo · Avalanche {summaryData.avalanche.months} mo · Minimums {summaryData.minimums.months} mo
            </div>
            {summaryData?.explain?.guardrail?.hybridExtraZeroed ? (
              <span className="text-xs text-muted-foreground">Guardrail active: surplus set to $0 (buffer {summaryData?.explain?.guardrail?.bufferTarget})</span>
            ) : null}
            {reserveSummary ? (
              <span className="text-xs text-muted-foreground">
                Reserve funding routed {formatCurrency(reserveSummary.borrowedTotal ?? reserveSummary.borrowedOutstanding ?? 0)} · outstanding {formatCurrency(reserveSummary.borrowedOutstanding ?? 0)}
              </span>
            ) : null}
            {form.watch('vehicle_prefs.active_vehicle') === 'iul' && form.watch('vehicle_prefs.iul')?.borrow_minimums ? (
              <span className="text-xs text-muted-foreground">Reserve minimums routing is on</span>
            ) : null}
          </div>
        ) : null}
      </div>

      <DashboardSection title="Routing" description="Controls how surplus cash is allocated each cycle.">
        <Card className="max-w-3xl border-none bg-background">
          <CardHeader>
            <CardTitle>Routing preferences</CardTitle>
            <CardDescription>Tune the cycle cadence and the strategy Budgefy should use when applying surplus.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Strategy">
                <Select
                  value={form.watch('routing_prefs.strategy')}
                  onValueChange={(value) => form.setValue('routing_prefs.strategy', value as StrategyConfig['routing_prefs']['strategy'], { shouldDirty: true })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="hybrid">Hybrid (reserve-aware)</SelectItem>
                    <SelectItem value="avalanche">Avalanche (highest APR first)</SelectItem>
                    <SelectItem value="minimums">Minimums only</SelectItem>
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">Controls how extra cash targets debts: Hybrid grows the reserve then attacks high APR balances; Avalanche uses APR-first; Minimums pays only the minimums.</p>
              </Field>
              <Field label="Active vehicle">
                <Select
                  value={form.watch('vehicle_prefs.active_vehicle') || 'iul'}
                  onValueChange={(value) => form.setValue('vehicle_prefs.active_vehicle' as any, value as any, { shouldDirty: true })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="iul">Reserve account (default)</SelectItem>
                    <SelectItem value="none">None</SelectItem>
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">Choose which reserve vehicle Hybrid models when deploying surplus.</p>
              </Field>
              <Field label="Soon window (days)">
                <Input type="number" {...form.register('routing_prefs.soon_window_days', { valueAsNumber: true })} />
                <p className="text-xs text-muted-foreground">Signals and scheduling consider due items within this horizon.</p>
              </Field>
              <Field label="Cycle start day">
                <Input type="number" {...form.register('routing_prefs.cycle.start_day', { valueAsNumber: true })} />
                <p className="text-xs text-muted-foreground">Day of month your budget cycle starts; informs suggested dates.</p>
              </Field>
              <Field label="Cycle frequency">
                <Select
                  value={form.watch('routing_prefs.cycle.frequency')}
                  onValueChange={(value) => form.setValue('routing_prefs.cycle.frequency', value as StrategyConfig['routing_prefs']['cycle']['frequency'], { shouldDirty: true })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="monthly">Monthly</SelectItem>
                    <SelectItem value="biweekly">Biweekly</SelectItem>
                    <SelectItem value="weekly">Weekly</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
            </div>
          </CardContent>
        </Card>
      </DashboardSection>

      <DashboardSection
        title="Upcoming cycle plan"
        description="These are the next automation steps Budgefy will surface in recommendations."
      >
        {schedule.isLoading ? (
          <div className="rounded-md border border-dashed border-border/60 p-3 text-sm text-muted-foreground">
            Computing schedule…
          </div>
        ) : schedule.error ? (
          <div className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
            Unable to load schedule. Try regenerating recommendations.
          </div>
        ) : schedule.data ? (
          <Card className="max-w-4xl border-border/70">
            <CardHeader className="gap-2">
              <CardTitle className="text-base font-medium">Cycle {schedule.data.cycle.frequency} · starts {new Date(schedule.data.cycle.start).toLocaleDateString()}</CardTitle>
              <CardDescription>
                Window through {new Date(schedule.data.cycle.end).toLocaleDateString()} · {schedule.data.items.length} actions planned
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              {schedule.data.items.length === 0 ? (
                <p className="text-muted-foreground">No transfers or payments scheduled for this cycle.</p>
              ) : (
                <div className="space-y-3">
                  {schedule.data.items.slice(0, 6).map((item, idx) => {
                    const when = new Date(item.date)
                    const amount = Number(item.amount || 0)
                    const amountLabel = amount.toLocaleString('en-US', {
                      style: 'currency',
                      currency: 'USD',
                      minimumFractionDigits: 0,
                    })
                    const title = item.type === 'transfer'
                      ? `Move ${amountLabel} to ${item.to ?? ''}`
                      : item.type === 'borrow'
                        ? `Borrow ${amountLabel} from ${item.from ?? ''}`
                        : `Pay ${amountLabel} to ${item.to ?? ''}`
                    return (
                      <div
                        key={`${item.type}-${item.date}-${item.to ?? ''}-${idx}`}
                        className="rounded-md border border-border/60 bg-background/50 p-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-medium text-foreground/90">{title}</span>
                          <span className="text-xs text-muted-foreground">{when.toLocaleDateString()}</span>
                        </div>
                        <div className="mt-1 text-xs text-muted-foreground">
                          {item.note ? `${item.note} · ` : ''}{item.type}
                          {item.from ? ` · from ${item.from}` : ''}
                        </div>
                      </div>
                    )
                  })}
                  {schedule.data.items.length > 6 ? (
                    <p className="text-xs text-muted-foreground">
                      +{schedule.data.items.length - 6} more automation steps scheduled this cycle
                    </p>
                  ) : null}
                </div>
              )}
            </CardContent>
          </Card>
        ) : (
          <div className="rounded-md border border-border/60 p-3 text-sm text-muted-foreground">
            No schedule available—save your strategy to generate one.
          </div>
        )}
      </DashboardSection>

      <DashboardSection title="Risk" description="Define buffers and APR alerts to keep spending disciplined.">
        <Card className="max-w-3xl border-none bg-background">
          <CardHeader>
            <CardTitle>Guardrails</CardTitle>
            <CardDescription>Cash buffer protects your runway. APR threshold informs avalanche priorities.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <Field label="Cash buffer target ($)">
              <Input type="number" {...form.register('risk_guardrails.buffer_target', { valueAsNumber: true })} />
            </Field>
            <Field label="High APR threshold (0-1)">
              <Input type="number" step="0.001" {...form.register('risk_guardrails.high_apr_threshold', { valueAsNumber: true })} />
            </Field>
          </CardContent>
        </Card>
      </DashboardSection>

      <DashboardSection title="Vehicles" description="Configure the reserve vehicle Hybrid uses to accelerate payoff.">
        <Card className="max-w-3xl border-none bg-background">
          <CardContent className="space-y-6">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium">Yield sweeps</p>
                <p className="text-xs text-muted-foreground">
                  Automatically move surplus above the buffer into designated yield accounts.
                </p>
              </div>
              <Switch
                checked={form.watch('vehicle_prefs.use_yield_sweeps')}
                onCheckedChange={(value) => form.setValue('vehicle_prefs.use_yield_sweeps', value, { shouldDirty: true })}
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Reserve modeling enabled">
                <Switch
                  disabled={(form.watch('vehicle_prefs.active_vehicle') || 'iul') !== 'iul'}
                  checked={!!(form.watch('vehicle_prefs.iul')?.enabled)}
                  onCheckedChange={(value) => form.setValue('vehicle_prefs.iul.enabled' as any, value, { shouldDirty: true })}
                />
                <p className="text-xs text-muted-foreground">Enable modeling of surplus routed into the reserve vehicle.</p>
              </Field>
              <Field label="Auto-route income">
                <Switch
                  disabled={(form.watch('vehicle_prefs.active_vehicle') || 'iul') !== 'iul'}
                  checked={!!(form.watch('vehicle_prefs.iul')?.auto_route_income)}
                  onCheckedChange={(value) => form.setValue('vehicle_prefs.iul.auto_route_income' as any, value, { shouldDirty: true })}
                />
                <p className="text-xs text-muted-foreground">Route inflows to the reserve and borrow back to cover obligations.</p>
              </Field>
              <Field label="Borrow for minimums">
                <Switch
                  disabled={(form.watch('vehicle_prefs.active_vehicle') || 'iul') !== 'iul'}
                  checked={!!(form.watch('vehicle_prefs.iul')?.borrow_minimums)}
                  onCheckedChange={(value) => form.setValue('vehicle_prefs.iul.borrow_minimums' as any, value, { shouldDirty: true })}
                />
                <p className="text-xs text-muted-foreground">Route monthly minimums through the reserve and borrow against it.</p>
              </Field>
              <Field label="Crediting rate (0-1)">
                <Input disabled={(form.watch('vehicle_prefs.active_vehicle') || 'iul') !== 'iul'} type="number" step="0.001" {...form.register('vehicle_prefs.iul.crediting_rate' as any, { valueAsNumber: true })} />
                <p className="text-xs text-muted-foreground">Annual crediting rate assumed for the reserve vehicle.</p>
              </Field>
              <Field label="Borrow rate (0-1)">
                <Input disabled={(form.watch('vehicle_prefs.active_vehicle') || 'iul') !== 'iul'} type="number" step="0.001" {...form.register('vehicle_prefs.iul.borrow_rate' as any, { valueAsNumber: true })} />
                <p className="text-xs text-muted-foreground">Annual borrowing rate applied to outstanding reserve loans.</p>
              </Field>
              <Field label="Minimum spread (0-1)">
                <Input disabled={(form.watch('vehicle_prefs.active_vehicle') || 'iul') !== 'iul'} type="number" step="0.001" {...form.register('vehicle_prefs.iul.spread_min' as any, { valueAsNumber: true })} />
                <p className="text-xs text-muted-foreground">Only act when crediting - borrow ≥ this threshold.</p>
              </Field>
              <Field label="Leverage ratio (x surplus)">
                <Input disabled={(form.watch('vehicle_prefs.active_vehicle') || 'iul') !== 'iul'} type="number" step="0.1" {...form.register('vehicle_prefs.iul.max_monthly_leverage_ratio' as any, { valueAsNumber: true })} />
                <p className="text-xs text-muted-foreground">Borrow up to this multiple of surplus to accelerate payoff.</p>
              </Field>
            </div>
          </CardContent>
        </Card>
      </DashboardSection>

      <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={save.isPending}>
          {save.isPending ? 'Saving…' : 'Save strategy'}
        </Button>
        <RegenerateButton />
        {save.isError ? (
          <Badge variant="destructive">Failed to save</Badge>
        ) : save.isSuccess ? (
          <Badge variant="secondary">Saved</Badge>
        ) : null}
      </form>
    </DashboardShell>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <Label>{label}</Label>
      {children}
    </div>
  )
}
