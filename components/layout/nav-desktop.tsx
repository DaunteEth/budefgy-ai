'use client'

import { RouteList } from './route-list'
import { ScrollArea } from '@/components/ui'

export function NavDesktop({ onLogout }: { onLogout?: () => void }) {
  return (
    <aside className="hidden lg:flex lg:w-[290px] xl:w-[320px]">
      <div className="flex h-screen min-h-screen w-full flex-col border-r border-border bg-sidebar text-sidebar-foreground">
        <div className="flex items-center gap-3 border-b border-sidebar-border px-6 py-5">
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary text-primary-foreground font-semibold">
            B
          </div>
          <div>
            <p className="text-base font-semibold tracking-tight">Budgefy</p>
            <p className="text-xs text-muted-foreground">Finance control center</p>
          </div>
        </div>
        <ScrollArea className="flex-1 px-4 py-6">
          <RouteList />
        </ScrollArea>
        <div className="border-t border-sidebar-border px-6 py-5 text-xs text-muted-foreground">
          <div className="flex items-center justify-between">
            <span>Stay balanced.</span>
            {onLogout ? (
              <button
                onClick={onLogout}
                className="text-xs font-medium text-primary hover:text-primary/80"
              >
                Logout
              </button>
            ) : null}
          </div>
        </div>
      </div>
    </aside>
  )
}
