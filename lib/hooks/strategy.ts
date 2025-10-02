'use client'

import { useEffect } from 'react'
import { useQuery, useQueryClient, useMutation } from '@tanstack/react-query'
import { apiJson } from '@/lib/api'
import { supabaseBrowser } from '@/lib/supabase-browser'
import type { StrategyConfig } from '@/lib/strategy/config'
import type { ForecastAll } from '@/lib/strategy/forecast'

export type StrategySummary = ForecastAll

export function useStrategySummary(userId?: string | null) {
  const queryClient = useQueryClient()
  const enabled = Boolean(userId)

  const q = useQuery<StrategySummary>({
    queryKey: ['strategy:summary', userId],
    enabled,
    queryFn: async () => {
      const res = await apiJson<{ ok: boolean; data?: StrategySummary; error?: string }>('/api/strategy/summary')
      if (!res?.ok) throw new Error(res?.error || 'Failed to load strategy summary')
      return res.data as StrategySummary
    },
    staleTime: 60_000,
  })

  useEffect(() => {
    if (!enabled) return
    const sb = supabaseBrowser()
    const tables = ['debts', 'transactions', 'recurring_transactions', 'strategy_config']
    const subs = tables.map((t) =>
      sb.channel(`strategy-summary-${t}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: t, filter: `user_id=eq.${userId}` }, () => {
          queryClient.invalidateQueries({ queryKey: ['strategy:summary', userId] })
        })
        .subscribe()
    )
    return () => { subs.forEach((c) => { try { sb.removeChannel(c) } catch {} }) }
  }, [enabled, userId, queryClient])

  return q
}

export type StrategySchedule = {
  cycle: { start: string; end: string; frequency: string; start_day: number }
  items: Array<{
    date: string
    type: 'transfer' | 'payment' | 'borrow'
    from?: string | null
    to?: string | null
    amount: number
    note?: string
  }>
}

export function useStrategySchedule(userId?: string | null) {
  const queryClient = useQueryClient()
  const enabled = Boolean(userId)
  const q = useQuery<StrategySchedule>({
    queryKey: ['strategy:schedule', userId],
    enabled,
    queryFn: async () => {
      const res = await apiJson<{ ok: boolean; data?: StrategySchedule; error?: string }>('/api/strategy/schedule')
      if (!res?.ok) throw new Error(res?.error || 'Failed to load strategy schedule')
      return res.data as StrategySchedule
    },
    staleTime: 300_000,
  })

  useEffect(() => {
    if (!enabled) return
    const sb = supabaseBrowser()
    const tables = ['recurring_transactions', 'strategy_config', 'debts']
    const subs = tables.map((t) =>
      sb.channel(`strategy-schedule-${t}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: t, filter: `user_id=eq.${userId}` }, () => {
          queryClient.invalidateQueries({ queryKey: ['strategy:schedule', userId] })
        })
        .subscribe()
    )
    return () => { subs.forEach((c) => { try { sb.removeChannel(c) } catch {} }) }
  }, [enabled, userId, queryClient])

  return q
}

export function useStrategyConfig() {
  const queryClient = useQueryClient()
  const q = useQuery<StrategyConfig>({
    queryKey: ['strategy:config', 'me'],
    queryFn: async () => {
      const res = await apiJson<{ ok: boolean; data?: StrategyConfig; error?: string }>('/api/strategy/config')
      if (!res?.ok) throw new Error(res?.error || 'Failed to load strategy config')
      return res.data as StrategyConfig
    },
    staleTime: 300_000,
  })

  useEffect(() => {
    const sb = supabaseBrowser()
    // Filter is applied when user context is available; without it, fall back to broad invalidation.
    const ch = sb
      .channel('strategy-config')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'strategy_config' }, () => {
        queryClient.invalidateQueries({ queryKey: ['strategy:config'] })
      })
      .subscribe()
    return () => { try { sb.removeChannel(ch) } catch {} }
  }, [queryClient])

  return q
}

export function useSaveStrategyConfig() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (values: StrategyConfig) => {
      const res = await apiJson<{ ok: boolean; data?: any; error?: string }>(
        '/api/strategy/config',
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(values),
        }
      )
      if (!res?.ok) throw new Error(res?.error || 'Failed to save strategy')
      return true
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['strategy:config'] })
      queryClient.invalidateQueries({ queryKey: ['strategy:summary'] })
      queryClient.invalidateQueries({ queryKey: ['metrics:progress'] })
      queryClient.invalidateQueries({ queryKey: ['recs:feed'] })
    },
  })
}

// Default export for robust imports in client pages
const strategyHooks = { useStrategySummary, useStrategyConfig, useSaveStrategyConfig, useStrategySchedule }
export default strategyHooks
