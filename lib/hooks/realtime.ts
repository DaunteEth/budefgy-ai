import { useEffect } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { supabaseBrowser } from '@/lib/supabase-browser'

export function useRealtimeSignalsRecommendations(userId?: string | null) {
  const qc = useQueryClient()
  useEffect(() => {
    if (!userId) return
    const sb = supabaseBrowser()
    const channel = sb.channel(`realtime-${userId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'signals', filter: `user_id=eq.${userId}` }, () => {
        qc.invalidateQueries({ queryKey: ['signals'] })
        qc.invalidateQueries({ queryKey: ['metrics', 'progress'] })
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'recommendations', filter: `user_id=eq.${userId}` }, () => {
        qc.invalidateQueries({ queryKey: ['recommendations'] })
        qc.invalidateQueries({ queryKey: ['metrics', 'progress'] })
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'strategy_config', filter: `user_id=eq.${userId}` }, () => {
        qc.invalidateQueries({ queryKey: ['strategy:config'] })
        qc.invalidateQueries({ queryKey: ['strategy:summary'] })
        qc.invalidateQueries({ queryKey: ['strategy:schedule'] })
        qc.invalidateQueries({ queryKey: ['recommendations'] })
        qc.invalidateQueries({ queryKey: ['signals'] })
        qc.invalidateQueries({ queryKey: ['metrics', 'progress'] })
      })
      .subscribe()
    return () => { sb.removeChannel(channel) }
  }, [userId, qc])
}
