import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { MinimumResult } from '@/lib/finance/minimums'
import { apiJson } from '@/lib/api'
import { useEffect } from 'react'
import { supabaseBrowser } from '@/lib/supabase-browser'

export type Debt = {
  id: string
  user_id: string
  name: string
  balance: number
  apr: number
  [key: string]: any
}

export function useDebts() {
  const key = ['debts']
  const query = useQuery({
    queryKey: key,
    queryFn: async () => {
      const { data } = await apiJson<{ data: Debt[] }>(`/api/debts`)
      return data
    },
    enabled: true,
    staleTime: 60_000,
  })

  // Supabase Realtime: invalidate on any debt change
  const qc = useQueryClient()
  useEffect(() => {
    const sb = supabaseBrowser()
    const channel = sb
      .channel('realtime:debts')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'debts' }, () => {
        qc.invalidateQueries({ queryKey: ['debts'] })
      })
      .subscribe()
    return () => { try { sb.removeChannel(channel) } catch {} }
  }, [qc])

  return query
}

export function useCreateDebt() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (payload: Partial<Debt>) => {
      const { data } = await apiJson<{ data: Debt }>(`/api/debts`, { method: 'POST', body: JSON.stringify(payload) })
      return data
    },
    onMutate: async (payload) => {
      await qc.cancelQueries({ queryKey: ['debts'] })
      const prev = qc.getQueryData<Debt[]>(['debts'])
      const optimistic: Debt = {
        id: `optimistic-debt-${Date.now()}`,
        user_id: 'me',
        name: (payload.name as string) || 'New Debt',
        balance: Number(payload.balance ?? 0),
        apr: Number(payload.apr ?? 0),
        ...payload,
      }
      qc.setQueryData<Debt[]>(['debts'], (old) => (old ? [optimistic, ...old] : [optimistic]))
      return { prev }
    },
    onError: (_err, _payload, ctx) => { if (ctx?.prev) qc.setQueryData(['debts'], ctx.prev) },
    onSettled: () => { qc.invalidateQueries({ queryKey: ['debts'] }) },
  })
}

export function useUpdateDebt(id: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (payload: Partial<Debt>) => {
      const { data } = await apiJson<{ data: Debt }>(`/api/debts/${id}`, { method: 'PATCH', body: JSON.stringify(payload) })
      return data
    },
    onMutate: async (payload) => {
      await qc.cancelQueries({ queryKey: ['debts'] })
      const prev = qc.getQueryData<Debt[]>(['debts'])
      qc.setQueryData<Debt[]>(['debts'], (old) => (old || []).map((d) => (d.id === id ? { ...d, ...payload } as Debt : d)))
      return { prev }
    },
    onError: (_err, _payload, ctx) => { if (ctx?.prev) qc.setQueryData(['debts'], ctx.prev) },
    onSettled: () => { qc.invalidateQueries({ queryKey: ['debts'] }) },
  })
}

export function useDeleteDebt(id: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async () => {
      await apiJson<void>(`/api/debts/${id}`, { method: 'DELETE' })
    },
    onMutate: async () => {
      await qc.cancelQueries({ queryKey: ['debts'] })
      const prev = qc.getQueryData<Debt[]>(['debts'])
      qc.setQueryData<Debt[]>(['debts'], (old) => (old || []).filter((d) => d.id !== id))
      return { prev }
    },
    onError: (_err, _v, ctx) => { if (ctx?.prev) qc.setQueryData(['debts'], ctx.prev) },
    onSettled: () => { qc.invalidateQueries({ queryKey: ['debts'] }) },
  })
}

export function useMinimumPreview() {
  return useMutation<MinimumResult, Error, any>({
    mutationFn: async (payload: any) => {
      const res = await apiJson<{ ok: boolean; data: MinimumResult; error?: string }>(
        `/api/debts/compute-minimum`,
        { method: 'POST', body: JSON.stringify(payload) }
      )
      if (!res?.ok) throw new Error(res?.error || 'Failed to compute minimum')
      return res.data
    },
  })
}
