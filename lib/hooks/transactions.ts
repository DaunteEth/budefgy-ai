import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiJson } from '@/lib/api'
import { useEffect } from 'react'
import { supabaseBrowser } from '@/lib/supabase-browser'

export type Transaction = {
  id: string
  user_id: string
  account_id: string | null
  amount: number
  description: string | null
  category: string | null
  occurred_at: string | null
  posted_at?: string | null
  source: 'manual' | 'plaid'
  pending?: boolean
  merchant?: string | null
}

export function useTransactions(params?: Record<string, string | number | boolean | null>) {
  const qs = new URLSearchParams()
  Object.entries(params || {}).forEach(([k, v]) => { if (v != null && v !== '') qs.set(k, String(v)) })
  const url = `/api/transactions${qs.toString() ? `?${qs.toString()}` : ''}`
  const query = useQuery<Transaction[]>({
    queryKey: ['transactions', qs.toString()],
    queryFn: async () => {
      const { data, ok, error } = await apiJson<{ ok: boolean; data: Transaction[]; error?: string }>(url)
      if (!ok) throw new Error(error || 'Failed to load transactions')
      return data
    },
    staleTime: 60_000,
  })

  // Supabase Realtime: invalidate when transactions change
  const qc = useQueryClient()
  useEffect(() => {
    const sb = supabaseBrowser()
    const channel = sb
      .channel('realtime:transactions')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'transactions' },
        () => {
          // invalidate all transaction queries
          qc.invalidateQueries({ queryKey: ['transactions'] })
        }
      )
      .subscribe()
    return () => { try { sb.removeChannel(channel) } catch {} }
  }, [qc])

  return query
}

export function useDeleteTransaction(id: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async () => {
      const res = await apiJson<{ ok: boolean; error?: string }>(`/api/transactions/${id}`, { method: 'DELETE' })
      if (!res?.ok) throw new Error(res?.error || 'Delete failed')
      return true
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['transactions'] })
      qc.invalidateQueries({ queryKey: ['accounts'] })
      qc.invalidateQueries({ queryKey: ['strategy:summary'] })
      qc.invalidateQueries({ queryKey: ['metrics:progress'] })
      qc.invalidateQueries({ queryKey: ['recs:feed'] })
      qc.invalidateQueries({ queryKey: ['signals:feed'] })
    },
  })
}

export function useCreateTransaction() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (payload: {
      account_id: string
      amount: number
      description?: string | null
      category?: string | null
      occurred_at?: string
      pending?: boolean
    }) => {
      const res = await apiJson<{ ok: boolean; error?: string }>('/api/transactions', {
        method: 'POST',
        body: JSON.stringify(payload),
      })
      if (!res?.ok) throw new Error(res?.error || 'Create failed')
      return true
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['transactions'] })
      qc.invalidateQueries({ queryKey: ['accounts'] })
      qc.invalidateQueries({ queryKey: ['strategy:summary'] })
      qc.invalidateQueries({ queryKey: ['metrics:progress'] })
      qc.invalidateQueries({ queryKey: ['recs:feed'] })
      qc.invalidateQueries({ queryKey: ['signals:feed'] })
    },
  })
}

export function useUpdateTransaction(id: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (patch: Partial<{
      amount: number
      description: string | null
      category: string | null
      occurred_at: string
      pending: boolean
    }>) => {
      const res = await apiJson<{ ok: boolean; error?: string }>(`/api/transactions/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      })
      if (!res?.ok) throw new Error(res?.error || 'Update failed')
      return true
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['transactions'] })
      qc.invalidateQueries({ queryKey: ['accounts'] })
      qc.invalidateQueries({ queryKey: ['strategy:summary'] })
      qc.invalidateQueries({ queryKey: ['metrics:progress'] })
      qc.invalidateQueries({ queryKey: ['recs:feed'] })
      qc.invalidateQueries({ queryKey: ['signals:feed'] })
    },
  })
}
