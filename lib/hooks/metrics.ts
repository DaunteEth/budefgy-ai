import { useQuery, useQueryClient } from '@tanstack/react-query'
import { apiJson } from '@/lib/api'
import { useEffect } from 'react'
import { supabaseBrowser } from '@/lib/supabase-browser'

export type ProgressMetrics = {
  signals: { open: number; acknowledged: number; resolved: number }
  recommendations: { pending: number; shown: number; completed: number; dismissed: number; snoozed: number }
}

export function useProgressMetrics() {
  const key = ['metrics', 'progress'] as const
  const query = useQuery<ProgressMetrics>({
    queryKey: key,
    queryFn: async () => {
      const { data, ok, error } = await apiJson<{ ok: boolean; data: ProgressMetrics; error?: string }>(`/api/metrics/progress`)
      if (!ok) throw new Error(error || 'Failed to load metrics')
      return data
    },
    staleTime: 60_000,
  })

  // Supabase Realtime: auto-invalidate KPIs when underlying tables change
  const qc = useQueryClient()
  useEffect(() => {
    const sb = supabaseBrowser()
    const channel = sb
      .channel('realtime:metrics')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'signals' }, () => qc.invalidateQueries({ queryKey: key }))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'recommendations' }, () => qc.invalidateQueries({ queryKey: key }))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'transactions' }, () => qc.invalidateQueries({ queryKey: key }))
      .subscribe()
    return () => { try { sb.removeChannel(channel) } catch {} }
  }, [qc])

  return query
}
