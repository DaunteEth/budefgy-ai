import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiJson } from '@/lib/api'
import { useEffect } from 'react'
import { supabaseBrowser } from '@/lib/supabase-browser'

export type Recommendation = {
  id: string
  user_id: string
  signal_id?: string | null
  title: string
  body?: string | null
  action?: string | null
  target_type?: string | null
  target_id?: string | null
  status: 'pending' | 'shown' | 'completed' | 'dismissed' | 'snoozed' | 'accepted' | 'expired'
  priority?: number | null
  engagement?: any
  expires_at?: string | null
  created_at?: string
  updated_at?: string
  [key: string]: any
}

export function useRecommendations(userId?: string | null) {
  const key = ['recommendations', userId]
  const query = useQuery<Recommendation[]>({
    queryKey: key,
    enabled: !!userId,
    queryFn: async () => {
      const { data, ok, error } = await apiJson<{ ok: boolean; data: Recommendation[]; error?: string }>(`/api/recommendations/feed`)
      if (!ok) throw new Error(error || 'Failed to load recommendations')
      return data
    }
  })

  // Supabase Realtime: auto-invalidate on recommendation changes
  const qc = useQueryClient()
  useEffect(() => {
    if (!userId) return
    const sb = supabaseBrowser()
    const channel = sb
      .channel('realtime:recommendations')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'recommendations' }, () => {
        qc.invalidateQueries({ queryKey: ['recommendations'] })
      })
      .subscribe()
    return () => { try { sb.removeChannel(channel) } catch {} }
  }, [qc, userId])

  return query
}

export function useUpdateRecommendation() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, patch }: { id: string; patch: Partial<Recommendation> }) => {
      const res = await apiJson<{ ok: boolean; data: Recommendation; error?: string }>(`/api/recommendations/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(patch)
      })
      if (!res.ok) throw new Error(res.error || 'Failed to update recommendation')
      return res.data
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['recommendations'] })
      qc.invalidateQueries({ queryKey: ['signals'] })
    }
  })
}

export function useSetRecommendationStatus() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, status, engagement }: { id: string; status: Recommendation['status']; engagement?: any }) => {
      const res = await apiJson<{ ok: boolean; error?: string }>(`/api/recommendations/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status, engagement })
      })
      if (!res.ok) throw new Error(res.error || 'Failed to update status')
      return true
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['recommendations'] })
      qc.invalidateQueries({ queryKey: ['signals'] })
    }
  })
}
