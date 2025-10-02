import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiJson } from '@/lib/api'
import { useEffect } from 'react'
import { supabaseBrowser } from '@/lib/supabase-browser'

export type Recurring = {
  id: string
  user_id: string
  name?: string | null
  type: string
  amount: number
  cadence: string
  next_due_at: string | null
}

export function useRecurring() {
  const query = useQuery({
    queryKey: ['recurring'],
    queryFn: async () => {
      const res = await apiJson<{ ok: boolean; data: Recurring[] }>(`/api/recurring`)
      return res.data
    },
    staleTime: 60_000,
  })

  // Supabase Realtime: invalidate on any recurring change
  const qc = useQueryClient()
  // Lazy import to avoid SSR issues
  try {
    // @ts-ignore dynamic import already at file top
  } catch {}
  // Use effect only on client
  if (typeof window !== 'undefined') {
    // eslint-disable-next-line react-hooks/rules-of-hooks
    const { useEffect } = require('react') as typeof import('react')
    // eslint-disable-next-line react-hooks/rules-of-hooks
    useEffect(() => {
      const { supabaseBrowser } = require('@/lib/supabase-browser')
      const sb = supabaseBrowser()
      const channel = sb
        .channel('realtime:recurring')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'recurring_transactions' }, () => {
          qc.invalidateQueries({ queryKey: ['recurring'] })
        })
        .subscribe()
      return () => { try { sb.removeChannel(channel) } catch {} }
    }, [qc])
  }

  return query
}

export function useCreateRecurring() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (payload: Partial<Recurring>) => {
      const res = await apiJson<{ ok: boolean; data: Recurring }>(`/api/recurring`, { method: 'POST', body: JSON.stringify(payload) })
      return res.data
    },
    onMutate: async (payload) => {
      await qc.cancelQueries({ queryKey: ['recurring'] })
      const prev = qc.getQueryData<Recurring[]>(['recurring'])
      const optimistic: Recurring = {
        id: `optimistic-recurring-${Date.now()}`,
        user_id: 'me',
        name: payload.name ?? 'New recurring',
        type: (payload.type as string) ?? 'expense',
        amount: Number(payload.amount ?? 0),
        cadence: (payload.cadence as string) ?? 'monthly',
        next_due_at: (payload.next_due_at as string) ?? null,
      }
      qc.setQueryData<Recurring[]>(['recurring'], (old) => (old ? [optimistic, ...old] : [optimistic]))
      return { prev }
    },
    onError: (_err, _payload, ctx) => { if (ctx?.prev) qc.setQueryData(['recurring'], ctx.prev) },
    onSettled: () => { qc.invalidateQueries({ queryKey: ['recurring'] }) },
  })
}

export function useUpdateRecurring(id: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (payload: Partial<Recurring>) => {
      const res = await apiJson<{ ok: boolean; data: Recurring }>(`/api/recurring/${id}`, { method: 'PATCH', body: JSON.stringify(payload) })
      return res.data
    },
    onMutate: async (payload) => {
      await qc.cancelQueries({ queryKey: ['recurring'] })
      const prev = qc.getQueryData<Recurring[]>(['recurring'])
      qc.setQueryData<Recurring[]>(['recurring'], (old) => (old || []).map((r) => (r.id === id ? { ...r, ...payload } as Recurring : r)))
      return { prev }
    },
    onError: (_err, _payload, ctx) => { if (ctx?.prev) qc.setQueryData(['recurring'], ctx.prev) },
    onSettled: () => { qc.invalidateQueries({ queryKey: ['recurring'] }) },
  })
}

export function useDeleteRecurring(id: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async () => { await apiJson<void>(`/api/recurring/${id}`, { method: 'DELETE' }) },
    onMutate: async () => {
      await qc.cancelQueries({ queryKey: ['recurring'] })
      const prev = qc.getQueryData<Recurring[]>(['recurring'])
      qc.setQueryData<Recurring[]>(['recurring'], (old) => (old || []).filter((r) => r.id !== id))
      return { prev }
    },
    onError: (_err, _v, ctx) => { if (ctx?.prev) qc.setQueryData(['recurring'], ctx.prev) },
    onSettled: () => { qc.invalidateQueries({ queryKey: ['recurring'] }) },
  })
}
