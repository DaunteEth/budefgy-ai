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
import { apiJson } from '@/lib/api'
import { useUser } from '@/lib/hooks/user'
import {
  useRecommendations,
  useUpdateRecommendation,
  useSetRecommendationStatus,
  type Recommendation,
} from '@/lib/hooks/recommendations'
import { useRealtimeSignalsRecommendations } from '@/lib/hooks/realtime'
import { StrategyCTA } from '@/components/marketing/strategy-cta'
import strategyHooks from '@/lib/hooks/strategy'

function formatDate(iso?: string | null) {
  if (!iso) return ''
  try {
    return new Date(iso).toLocaleString()
  } catch {
    return String(iso)
  }
}

function provenanceFromBody(text: string | null | undefined): string | null {
  if (!text) return null
  try {
    const lower = text.toLowerCase()
    if (lower.includes('threshold') || lower.includes('window')) return text
    if (lower.includes('available') && lower.includes('target')) return text
    return null
  } catch {
    return null
  }
}

function RecommendationCard({
  recommendation,
  onPatch,
  onStatus,
}: {
  recommendation: Recommendation
  onPatch: (id: string, patch: Partial<Recommendation>) => void
  onStatus: (id: string, status: Recommendation['status']) => void
}) {
  const body = useMemo(() => (recommendation.body ? String(recommendation.body) : ''), [recommendation.body])
  const provenance = useMemo(() => provenanceFromBody(recommendation.body as any), [recommendation.body])

  return (
    <Card className="border-border/70 bg-background">
      <CardHeader>
        <div className="flex items-center gap-2">
          <CardTitle className="text-base font-semibold">
            {recommendation.title}
          </CardTitle>
          <Badge variant="outline">Priority {recommendation.priority ?? 0}</Badge>
        </div>
        <CardDescription>{formatDate(recommendation.created_at)}</CardDescription>
        {provenance ? <p className="text-xs text-muted-foreground">{provenance}</p> : null}
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        {body ? <p className="text-foreground/80">{body}</p> : null}
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="secondary">{recommendation.status}</Badge>
          {recommendation.status === 'pending' ? (
            <Button
              variant="outline"
              size="sm"
              onClick={() => onStatus(recommendation.id, 'shown')}
            >
              Mark shown
            </Button>
          ) : null}
          {!(recommendation.status === 'completed' || recommendation.status === 'accepted') ? (
            <Button
              variant="default"
              size="sm"
              onClick={() => onPatch(recommendation.id, { status: 'completed' })}
            >
              Complete
            </Button>
          ) : null}
          {recommendation.status !== 'dismissed' ? (
            <Button
              variant="outline"
              size="sm"
              onClick={() => onStatus(recommendation.id, 'dismissed')}
            >
              Dismiss
            </Button>
          ) : null}
        </div>
      </CardContent>
    </Card>
  )
}

export default function RecommendationsPage() {
  const { userId, loading } = useUser()
  const { data, isLoading, error } = useRecommendations(userId)
  const update = useUpdateRecommendation()
  const setStatus = useSetRecommendationStatus()
  const { data: cfg } = strategyHooks.useStrategyConfig()
  const schedule = strategyHooks.useStrategySchedule(userId)

  useRealtimeSignalsRecommendations(userId)

  const onPatch = (id: string, patch: Partial<Recommendation>) => update.mutate({ id, patch })
  const onStatus = (id: string, status: Recommendation['status']) => setStatus.mutate({ id, status })

  async function regenerate() {
    try {
      await apiJson('/api/recommendations/generate', {
        method: 'POST',
        body: JSON.stringify({ user_id: userId }),
      })
    } catch (error) {
      console.error('Regenerate failed', error)
      alert('Regeneration failed. Please try again.')
    }
  }

  if (loading || isLoading) {
    return <div className="p-4 text-sm text-muted-foreground">Loading recommendations…</div>
  }

  if (error) {
    return (
      <div className="p-4 text-sm text-destructive">
        Failed to load recommendations: {(error as Error)?.message}
      </div>
    )
  }

  const recommendations = data ?? []

  return (
    <DashboardShell>
      <DashboardHeader
        title="Recommendations"
        description="Act on prioritized, context-aware tasks sourced from your signals and cash flow."
        actions={
          <Button variant="outline" size="sm" onClick={regenerate}>
            Regenerate
          </Button>
        }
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
                <span className="font-medium">Next cycle:</span>
                <span>{new Date(schedule.data.cycle.start).toLocaleDateString()} → {new Date(schedule.data.cycle.end).toLocaleDateString()}</span>
                <span>({schedule.data.cycle.frequency})</span>
                <span>{schedule.data.items.length} planned actions</span>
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
                  <span>…and {schedule.data.items.length - 3} more this cycle</span>
                ) : null}
              </div>
            </div>
          ) : null}
        </div>
      </DashboardSection>

      <DashboardSection
        title="Active recommendations"
        description="Complete or dismiss items as you work through your action plan."
      >
        {recommendations.length === 0 ? (
          <EmptyState
            title="You're all caught up"
            description="Once automation surfaces new recommendations, they will appear here."
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {recommendations.map((recommendation) => (
              <RecommendationCard
                key={recommendation.id}
                recommendation={recommendation}
                onPatch={onPatch}
                onStatus={onStatus}
              />
            ))}
          </div>
        )}
      </DashboardSection>
    </DashboardShell>
  )
}
