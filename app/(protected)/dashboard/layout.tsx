'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Bell, Sun, UserRound } from 'lucide-react'

import { supabaseBrowser } from '@/lib/supabase-browser'
import { useUser } from '@/lib/hooks/user'
import { useRealtimeSignalsRecommendations } from '@/lib/hooks/realtime'
import { NavDesktop } from '@/components/layout/nav-desktop'
import { NavMobile } from '@/components/layout/nav-mobile'
import { Button, Separator } from '@/components/ui'

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter()
  const { user, userId } = useUser()
  const [signingOut, setSigningOut] = useState(false)

  useRealtimeSignalsRecommendations(userId)

  async function logout() {
    try {
      setSigningOut(true)
      const sb = supabaseBrowser()
      await sb.auth.signOut()
      router.replace('/login')
    } finally {
      setSigningOut(false)
    }
  }

  return (
    <div className="relative flex min-h-screen bg-background">
      <NavDesktop onLogout={logout} />
      <div className="flex min-h-screen flex-1 flex-col">
        <NavMobile onLogout={logout} />
        <header className="sticky top-0 z-30 hidden items-center justify-between border-b border-border bg-background/95 px-6 py-4 backdrop-blur lg:flex">
          <div className="flex items-center gap-6">
            <div>
              <p className="text-sm text-muted-foreground">Welcome back</p>
              <p className="text-lg font-semibold text-foreground">
                {user?.email || 'Your finance HQ'}
              </p>
            </div>
            <Separator orientation="vertical" className="h-8" />
            <p className="text-xs text-muted-foreground hidden xl:block">
              Track assets, debts, recurring cash flow, and strategy recommendations in one workspace.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="icon" aria-label="Notifications">
              <Bell className="h-4 w-4" />
            </Button>
            <Button variant="ghost" size="icon" aria-label="Theme">
              <Sun className="h-4 w-4" />
            </Button>
            <div className="flex items-center gap-2 rounded-full border border-border px-3 py-1.5 text-sm">
              <UserRound className="h-4 w-4 text-muted-foreground" />
              <span className="truncate max-w-[140px]">{user?.email ?? 'Signed in'}</span>
            </div>
            <Button
              variant="secondary"
              size="sm"
              onClick={logout}
              disabled={signingOut}
              className="ml-2"
            >
              {signingOut ? 'Signing out…' : 'Sign out'}
            </Button>
          </div>
        </header>
        <main className="flex-1 bg-muted/20">
          {children}
        </main>
      </div>
    </div>
  )
}
