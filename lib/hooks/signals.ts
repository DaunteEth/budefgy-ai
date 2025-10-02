import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiJson } from '@/lib/api'
import { useEffect } from 'react'
import { supabaseBrowser } from '@/lib/supabase-browser'

export type Signal = {
  id: string
  user_id: string
  kind: string
  status: 'open'|'active'|'acknowledged'|'resolved'
  severity?: 'info'|'low'|'medium'|'high'|'critical'
  score?: number
  time_relevance?: any
  context?: Record<string, any>
  created_at?: string
  updated_at?: string
  [key: string]: any
}

export function useSignals(userId?: string | null) {
  const key = ['signals', userId]
  const query = useQuery<Signal[]>({
    queryKey: key,
    enabled: !!userId,
    queryFn: async () => {
      const { data, ok, error } = await apiJson<{ ok: boolean; data: Signal[]; error?: string }>(`/api/signals/feed`)
      if (!ok) throw new Error(error || 'Failed to load signals')
      return data
    }
  })

  // Supabase Realtime: auto-invalidate on signal changes
  const qc = useQueryClient()
  useEffect(() => {
    if (!userId) return
    const sb = supabaseBrowser()
    const channel = sb
      .channel('realtime:signals')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'signals' }, () => {
        qc.invalidateQueries({ queryKey: ['signals'] })
        qc.invalidateQueries({ queryKey: ['recommendations'] })
      })
      .subscribe()
    return () => { try { sb.removeChannel(channel) } catch {} }
  }, [qc, userId])

  return query
}

export function useUpdateSignal() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, patch }: { id: string; patch: Partial<Signal> }) => {
      const res = await apiJson<{ ok: boolean; data: Signal; error?: string }>(`/api/signals/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(patch)
      })
      if (!res.ok) throw new Error(res.error || 'Failed to update signal')
      return res.data
    },
    onSuccess: (_data, variables) => {
      // Invalidate signals list; userId unknown here, so broad-key invalidate
      qc.invalidateQueries({ queryKey: ['signals'] })
      // Also invalidate recs as signal status could impact feed ranking
      qc.invalidateQueries({ queryKey: ['recommendations'] })
    }
  })
}
