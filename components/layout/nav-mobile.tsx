'use client'

import { useState } from 'react'
import { Menu } from 'lucide-react'

import { RouteList } from './route-list'
import {
  Button,
  Sheet,
  SheetTrigger,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
  SheetFooter,
  SheetClose,
} from '@/components/ui'

export function NavMobile({ onLogout }: { onLogout?: () => void }) {
  const [open, setOpen] = useState(false)
  return (
    <header className="flex items-center justify-between border-b border-border bg-background px-4 py-3 shadow-sm lg:hidden">
      <div className="flex items-center gap-3">
        <div className="flex h-9 w-9 items-center justify-center rounded-full bg-primary text-primary-foreground font-semibold">
          B
        </div>
        <div>
          <p className="text-sm font-semibold leading-tight">Budgefy</p>
          <p className="text-xs text-muted-foreground">Finance control center</p>
        </div>
      </div>
      <div className="flex items-center gap-2">
        {onLogout ? (
          <Button variant="ghost" size="sm" onClick={onLogout} className="text-xs">
            Logout
          </Button>
        ) : null}
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetTrigger asChild>
            <Button size="icon" variant="ghost" aria-label="Open navigation">
              <Menu className="h-5 w-5" />
            </Button>
          </SheetTrigger>
          <SheetContent className="w-[280px] sm:w-[320px]">
            <SheetHeader className="mb-4 text-left">
              <SheetTitle>Navigation</SheetTitle>
              <SheetDescription>Move between Budgefy surfaces.</SheetDescription>
            </SheetHeader>
            <div className="flex-1 overflow-y-auto pr-2">
              <RouteList onNavigate={() => setOpen(false)} />
            </div>
            <SheetFooter>
              {onLogout ? (
                <SheetClose asChild>
                  <Button variant="secondary" onClick={onLogout}>
                    Sign out
                  </Button>
                </SheetClose>
              ) : null}
            </SheetFooter>
          </SheetContent>
        </Sheet>
      </div>
    </header>
  )
}
