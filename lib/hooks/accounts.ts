import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiJson } from '@/lib/api'
import { useEffect } from 'react'
import { supabaseBrowser } from '@/lib/supabase-browser'

export type Account = {
  id: string
  user_id: string
  name: string
  balance: number | null
  available: number | null
  currency: string
  external_id: string | null
  source: 'plaid' | 'manual' | 'system'
  class: 'depository'|'investment'|'credit'|'loan'|'debt'|'cash'|'other'
  institution: string | null
  is_closed: boolean
}

export function useAccounts() {
  const query = useQuery({
    queryKey: ['accounts'],
    queryFn: async () => {
      const { data } = await apiJson<{ data: Account[] }>(`/api/accounts`)
      return data
    },
    staleTime: 60_000,
  })

  // Supabase Realtime: invalidate on any account change
  const qc = useQueryClient()
  useEffect(() => {
    const sb = supabaseBrowser()
    const channel = sb
      .channel('realtime:accounts')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'accounts' }, () => {
        qc.invalidateQueries({ queryKey: ['accounts'] })
      })
      .subscribe()
    return () => { try { sb.removeChannel(channel) } catch {} }
  }, [qc])

  return query
}

export function useCreateAccount() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (payload: Partial<Account>) => {
      const { data } = await apiJson<{ data: Account }>(`/api/accounts`, { method: 'POST', body: JSON.stringify(payload) })
      return data
    },
    onMutate: async (payload) => {
      await qc.cancelQueries({ queryKey: ['accounts'] })
      const prev = qc.getQueryData<Account[]>(['accounts'])
      const optimistic: Account = {
        id: `optimistic-account-${Date.now()}`,
        user_id: 'me',
        name: payload.name || 'New Account',
        balance: (payload as any)?.balance ?? 0,
        available: (payload as any)?.available ?? (payload as any)?.balance ?? 0,
        currency: (payload as any)?.currency || 'USD',
        external_id: null,
        source: (payload as any)?.source || 'manual',
        class: (payload as any)?.class || 'other',
        institution: (payload as any)?.institution ?? null,
        is_closed: false,
      }
      qc.setQueryData<Account[]>(['accounts'], (old) => (old ? [optimistic, ...old] : [optimistic]))
      return { prev }
    },
    onError: (_err, _payload, ctx) => {
      if (ctx?.prev) qc.setQueryData(['accounts'], ctx.prev)
    },
    onSettled: () => { qc.invalidateQueries({ queryKey: ['accounts'] }) },
  })
}

export function useUpdateAccount(id: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (payload: Partial<Account>) => {
      const { data } = await apiJson<{ data: Account }>(`/api/accounts/${id}`, { method: 'PATCH', body: JSON.stringify(payload) })
      return data
    },
    onMutate: async (payload) => {
      await qc.cancelQueries({ queryKey: ['accounts'] })
      const prev = qc.getQueryData<Account[]>(['accounts'])
      qc.setQueryData<Account[]>(['accounts'], (old) =>
        (old || []).map((a) => (a.id === id ? { ...a, ...payload } as Account : a))
      )
      return { prev }
    },
    onError: (_err, _payload, ctx) => { if (ctx?.prev) qc.setQueryData(['accounts'], ctx.prev) },
    onSettled: () => { qc.invalidateQueries({ queryKey: ['accounts'] }) },
  })
}

export function useDeleteAccount(id: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async () => { await apiJson<void>(`/api/accounts/${id}`, { method: 'DELETE' }) },
    onMutate: async () => {
      await qc.cancelQueries({ queryKey: ['accounts'] })
      const prev = qc.getQueryData<Account[]>(['accounts'])
      qc.setQueryData<Account[]>(['accounts'], (old) => (old || []).filter((a) => a.id !== id))
      return { prev }
    },
    onError: (_err, _v, ctx) => { if (ctx?.prev) qc.setQueryData(['accounts'], ctx.prev) },
    onSettled: () => { qc.invalidateQueries({ queryKey: ['accounts'] }) },
  })
}
