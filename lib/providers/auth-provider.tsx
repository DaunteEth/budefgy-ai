'use client'

import React, { createContext, useContext, useEffect, useMemo, useState } from 'react'
import type { Session, User } from '@supabase/supabase-js'
import { supabaseBrowser } from '@/lib/supabase-browser'

export type AuthContextValue = {
  user: User | null
  userId: string | null
  session: Session | null
  loading: boolean
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const sb = supabaseBrowser()
    let mounted = true
    ;(async () => {
      try {
        // Single initial fetch to collapse call storm
        const [{ data: userRes }, { data: sessionRes }] = await Promise.all([
          sb.auth.getUser(),
          sb.auth.getSession(),
        ])
        if (!mounted) return
        setUser(userRes.user ?? null)
        setSession(sessionRes.session ?? null)
      } finally {
        if (mounted) setLoading(false)
      }
    })()
    const { data: sub } = sb.auth.onAuthStateChange((_event, _session) => {
      setUser(_session?.user ?? null)
      setSession(_session ?? null)
    })
    return () => {
      mounted = false
      sub.subscription.unsubscribe()
    }
  }, [])

  const value = useMemo<AuthContextValue>(() => ({
    user,
    userId: user?.id ?? null,
    session,
    loading,
  }), [user, session, loading])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
