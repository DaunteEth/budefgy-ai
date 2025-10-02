'use client'

import { useMemo } from 'react'

import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui'
import { DashboardHeader, DashboardSection, DashboardShell, EmptyState } from '@/components/layout/dashboard-shell'
import { useUser } from '@/lib/hooks/user'
import { useSignals, useUpdateSignal, type Signal } from '@/lib/hooks/signals'
import { useRealtimeSignalsRecommendations } from '@/lib/hooks/realtime'
import { StrategyCTA } from '@/components/marketing/strategy-cta'
import strategyHooks from '@/lib/hooks/strategy'

function formatDate(iso?: string) {
  if (!iso) return ''
  try {
    return new Date(iso).toLocaleString()
  } catch {
    return iso
  }
}

function provenanceFromContext(ctx: any): string | null {
  try {
    if (!ctx || typeof ctx !== 'object') return null
    if ('target' in ctx && 'available' in ctx) {
      const available = Number(ctx.available || 0).toFixed(2)
      const target = Number(ctx.target || 0).toFixed(2)
      const deficit = Number(
        ctx.deficit || Math.max(0, Number(ctx.target || 0) - Number(ctx.available || 0))
      ).toFixed(2)
      return `Buffer target $${target} • available $${available} • deficit $${deficit}`
    }
    if ('apr_threshold' in ctx) {
      return `APR threshold ${(Number(ctx.apr_threshold || 0) * 100).toFixed(1)}%`
    }
    if ('soon_window_days' in ctx) {
      return `Soon window ${ctx.soon_window_days} days`
    }
    return null
  } catch {
    return null
  }
}

function SignalCard({ signal, onUpdate }: { signal: Signal; onUpdate: (id: string, patch: Partial<Signal>) => void }) {
  const context = useMemo(() => {
    try {
      return signal.context ? JSON.stringify(signal.context, null, 2) : null
    } catch {
      return null
    }
  }, [signal.context])

  const provenance = useMemo(() => provenanceFromContext(signal.context), [signal.context])

  return (
    <Card className="border-border/70 bg-background">
      <CardHeader className="space-y-2">
        <div className="flex items-center gap-2 text-sm">
          <Badge variant="secondary">{signal.kind}</Badge>
          {signal.severity && <Badge variant="outline">{signal.severity}</Badge>}
          <span className="text-xs text-muted-foreground">
            score {Number(signal.score ?? 0).toFixed(2)}
          </span>
        </div>
        <CardTitle className="text-base">{signal.title ?? signal.kind}</CardTitle>
        <CardDescription>{formatDate(signal.created_at)}</CardDescription>
        {provenance ? (
          <p className="text-xs text-muted-foreground">{provenance}</p>
        ) : null}
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        {signal.body ? <p className="text-foreground/80">{String(signal.body)}</p> : null}
        {context ? (
          <pre className="max-h-48 overflow-auto rounded-md bg-muted/40 p-3 text-xs text-muted-foreground">
            {context}
          </pre>
        ) : null}
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline">{signal.status}</Badge>
          {signal.status !== 'acknowledged' && signal.status !== 'resolved' ? (
            <Button
              variant="outline"
              size="sm"
              onClick={() => onUpdate(signal.id, { status: 'acknowledged' })}
            >
              Acknowledge
            </Button>
          ) : null}
          {signal.status !== 'resolved' ? (
            <Button
              variant="default"
              size="sm"
              onClick={() => onUpdate(signal.id, { status: 'resolved' })}
            >
              Resolve
            </Button>
          ) : null}
        </div>
      </CardContent>
    </Card>
  )
}

export default function SignalsPage() {
  const { userId, loading } = useUser()
  const { data, isLoading, error } = useSignals(userId)
  const update = useUpdateSignal()
  const { data: cfg } = strategyHooks.useStrategyConfig()
  const schedule = strategyHooks.useStrategySchedule(userId)

  useRealtimeSignalsRecommendations(userId)

  const onUpdate = (id: string, patch: Partial<Signal>) => update.mutate({ id, patch })

  if (loading || isLoading) {
    return <div className="p-4 text-sm text-muted-foreground">Loading signals…</div>
  }

  if (error) {
    return (
      <div className="p-4 text-sm text-destructive">
        Failed to load signals: {(error as Error)?.message}
      </div>
    )
  }

  const signals = data ?? []

  return (
    <DashboardShell>
      <DashboardHeader
        title="Signals"
        description="Signals capture anomalies, looming due dates, and risk guardrail breaches that demand attention."
      />

      <DashboardSection
        title="Your payoff forecast"
        description="Hybrid vs Avalanche vs Minimums, calculated from your data."
      >
        {cfg ? (
          <div className="mb-3 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <span>Strategy: <span className="font-medium">{cfg.routing_prefs.strategy}</span></span>
            <span>Reserve vehicle: <span className="font-medium">{cfg.vehicle_prefs.active_vehicle === 'iul' ? 'active' : 'off'}</span></span>
            {cfg.vehicle_prefs.active_vehicle === 'iul' && cfg.vehicle_prefs.iul ? (
              <>
                <span>Spread floor {(cfg.vehicle_prefs.iul.spread_min * 100).toFixed(1)}%</span>
                <span>Leverage x{Number(cfg.vehicle_prefs.iul.max_monthly_leverage_ratio ?? 1).toFixed(1)}</span>
                {cfg.vehicle_prefs.iul.borrow_minimums ? <span>Minimums financed</span> : null}
              </>
            ) : null}
            <span>Soon window: {cfg.routing_prefs.soon_window_days}d</span>
            <span>Buffer: ${cfg.risk_guardrails.buffer_target}</span>
          </div>
        ) : null}
        <StrategyCTA />
        <div className="mt-4">
          {schedule.isLoading ? (
            <p className="text-xs text-muted-foreground">Loading schedule…</p>
          ) : schedule.error ? null : schedule.data ? (
            <div className="space-y-2 text-xs text-muted-foreground">
              <div className="flex flex-wrap items-center gap-2 text-sm text-foreground/80">
                <span className="font-medium">Cycle window:</span>
                <span>{new Date(schedule.data.cycle.start).toLocaleDateString()} → {new Date(schedule.data.cycle.end).toLocaleDateString()}</span>
                <span>({schedule.data.cycle.frequency})</span>
                <span>{schedule.data.items.length} actions queued</span>
              </div>
              <div className="space-y-1">
                {schedule.data.items.slice(0, 3).map((item, idx) => {
                  const when = new Date(item.date)
                  const amt = Number(item.amount || 0).toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })
                  return (
                    <div key={`${item.type}-${item.date}-${idx}`} className="flex flex-wrap items-center gap-2">
                      <span className="font-medium text-foreground/80">{when.toLocaleDateString()}</span>
                      <span>{item.type}</span>
                      <span>· {amt}</span>
                      {item.to ? <span>→ {item.to}</span> : null}
                    </div>
                  )
                })}
                {schedule.data.items.length > 3 ? (
                  <span>…and {schedule.data.items.length - 3} more scheduled</span>
                ) : null}
              </div>
            </div>
          ) : null}
        </div>
      </DashboardSection>

      <DashboardSection
        title="Automation feed"
        description="Resolve signals to keep recommendations fresh and maintain a healthy financial posture."
      >
        {signals.length === 0 ? (
          <EmptyState
            title="No active signals"
            description="Link accounts and configure strategy guardrails to start receiving alerts."
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {signals.map((signal) => (
              <SignalCard key={signal.id} signal={signal} onUpdate={onUpdate} />
            ))}
          </div>
        )}
      </DashboardSection>
    </DashboardShell>
  )
}
