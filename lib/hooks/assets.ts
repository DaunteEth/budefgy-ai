import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiJson } from '@/lib/api'
import { useEffect } from 'react'
import { supabaseBrowser } from '@/lib/supabase-browser'

export type Asset = {
  id: string
  user_id: string
  name: string
  account_id: string | null
  value: number
  type: string | null
  source: 'plaid' | 'manual' | 'system'
}

export function useAssets() {
  const query = useQuery({
    queryKey: ['assets'],
    queryFn: async () => {
      const { data } = await apiJson<{ data: Asset[] }>(`/api/assets`)
      return data
    },
    staleTime: 60_000,
  })

  // Supabase Realtime: invalidate on any asset change
  const qc = useQueryClient()
  useEffect(() => {
    const sb = supabaseBrowser()
    const channel = sb
      .channel('realtime:assets')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'assets' }, () => {
        qc.invalidateQueries({ queryKey: ['assets'] })
      })
      .subscribe()
    return () => { try { sb.removeChannel(channel) } catch {} }
  }, [qc])

  return query
}

export function useCreateAsset() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (payload: Partial<Asset>) => {
      const { data } = await apiJson<{ data: Asset }>(`/api/assets`, { method: 'POST', body: JSON.stringify(payload) })
      return data
    },
    onMutate: async (payload) => {
      await qc.cancelQueries({ queryKey: ['assets'] })
      const prev = qc.getQueryData<Asset[]>(['assets'])
      const optimistic: Asset = {
        id: `optimistic-asset-${Date.now()}`,
        user_id: 'me',
        name: payload.name || 'New Asset',
        account_id: (payload as any)?.account_id ?? null,
        value: (payload as any)?.value ?? 0,
        type: (payload as any)?.type ?? null,
        source: (payload as any)?.source || 'manual',
      }
      qc.setQueryData<Asset[]>(['assets'], (old) => (old ? [optimistic, ...old] : [optimistic]))
      return { prev }
    },
    onError: (_err, _payload, ctx) => { if (ctx?.prev) qc.setQueryData(['assets'], ctx.prev) },
    onSettled: () => { qc.invalidateQueries({ queryKey: ['assets'] }) },
  })
}

export function useUpdateAsset(id: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (payload: Partial<Asset>) => {
      const { data } = await apiJson<{ data: Asset }>(`/api/assets/${id}`, { method: 'PATCH', body: JSON.stringify(payload) })
      return data
    },
    onMutate: async (payload) => {
      await qc.cancelQueries({ queryKey: ['assets'] })
      const prev = qc.getQueryData<Asset[]>(['assets'])
      qc.setQueryData<Asset[]>(['assets'], (old) => (old || []).map((a) => (a.id === id ? { ...a, ...payload } as Asset : a)))
      return { prev }
    },
    onError: (_err, _payload, ctx) => { if (ctx?.prev) qc.setQueryData(['assets'], ctx.prev) },
    onSettled: () => { qc.invalidateQueries({ queryKey: ['assets'] }) },
  })
}

export function useDeleteAsset(id: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async () => { await apiJson<void>(`/api/assets/${id}`, { method: 'DELETE' }) },
    onMutate: async () => {
      await qc.cancelQueries({ queryKey: ['assets'] })
      const prev = qc.getQueryData<Asset[]>(['assets'])
      qc.setQueryData<Asset[]>(['assets'], (old) => (old || []).filter((a) => a.id !== id))
      return { prev }
    },
    onError: (_err, _v, ctx) => { if (ctx?.prev) qc.setQueryData(['assets'], ctx.prev) },
    onSettled: () => { qc.invalidateQueries({ queryKey: ['assets'] }) },
  })
}
