'use client'

import { useEffect } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { supabaseBrowser } from '@/lib/supabase-browser'

const TABLES = [
  'transactions',
  'accounts',
  'assets',
  'debts',
  'recurring_transactions',
  'recommendations',
  'signals',
]

export function RealtimeProvider({ children }: { children: React.ReactNode }) {
  const qc = useQueryClient()
  useEffect(() => {
    const sb = supabaseBrowser()
    const chan = sb
      .channel('realtime:all')
      .on('postgres_changes', { event: '*', schema: 'public' }, (payload) => {
        const table = (payload as any)?.table || (payload as any)?.table_name
        if (!table) return
        // Map table to react-query keys and invalidate
        const keys: string[] = []
        if (table === 'transactions' || table === 'plaid_transactions') keys.push('transactions')
        if (table === 'accounts') keys.push('accounts')
        if (table === 'assets' || table === 'investment_holdings') keys.push('assets')
        if (table === 'debts') keys.push('debts')
        if (table === 'recurring_transactions') keys.push('recurring')
        if (table === 'recommendations') keys.push('recommendations', 'metrics:progress')
        if (table === 'signals') keys.push('signals', 'metrics:progress')
        for (const k of keys) {
          qc.invalidateQueries({ predicate: (q) => Array.isArray(q.queryKey) && String(q.queryKey[0]).startsWith(k) })
        }
      })
      .subscribe()

    return () => { try { sb.removeChannel(chan) } catch {} }
  }, [qc])

  return <>{children}</>
}
