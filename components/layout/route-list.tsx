'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import type { ComponentType, SVGProps } from 'react'
import {
  LayoutDashboard,
  Sparkles,
  Waves,
  Wallet2,
  CreditCard,
  Repeat,
  PiggyBank,
  BarChart3,
  ArrowRightLeft,
} from 'lucide-react'

import { cn } from '@/lib/utils'

export type RouteItem = {
  label: string
  href: string
  icon: ComponentType<SVGProps<SVGSVGElement>>
  badge?: string
  inNav?: boolean
}

type RouteGroup = {
  title: string
  items: RouteItem[]
}

export const routeGroups: RouteGroup[] = [
  {
    title: 'Overview',
    items: [
      { label: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
      { label: 'Recommendations', href: '/dashboard/recommendations', icon: Sparkles },
      { label: 'Signals', href: '/dashboard/signals', icon: Waves },
    ],
  },
  {
    title: 'Accounts',
    items: [
      { label: 'Accounts', href: '/dashboard/accounts', icon: Wallet2 },
      { label: 'Transactions', href: '/dashboard/transactions', icon: ArrowRightLeft },
      { label: 'Recurring', href: '/dashboard/recurring', icon: Repeat },
    ],
  },
  {
    title: 'Planning',
    items: [
      { label: 'Assets', href: '/dashboard/assets', icon: PiggyBank },
      { label: 'Debts', href: '/dashboard/debts', icon: CreditCard },
      { label: 'Strategy', href: '/dashboard/strategy', icon: BarChart3 },
    ],
  },
]

export function RouteList({
  onNavigate,
  variant = 'sidebar',
}: {
  onNavigate?: () => void
  variant?: 'sidebar' | 'menu'
}) {
  const pathname = usePathname()

  return (
    <nav className="flex flex-col gap-6">
      {routeGroups.map((group) => (
        <div key={group.title} className="space-y-3">
          <p className="px-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {group.title}
          </p>
          <ul className="space-y-1">
            {group.items.map((item) => {
              const active = pathname === item.href || pathname.startsWith(`${item.href}/`)
              const Icon = item.icon
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={onNavigate}
                    className={cn(
                      'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                      active
                        ? 'bg-primary/10 text-foreground shadow-sm ring-1 ring-primary/40'
                        : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                    )}
                  >
                    <Icon className="h-4 w-4" />
                    <span className="flex-1 truncate">{item.label}</span>
                    {item.badge ? (
                      <span className="rounded-full bg-primary/10 px-2 text-xs text-primary">
                        {item.badge}
                      </span>
                    ) : null}
                  </Link>
                </li>
              )
            })}
          </ul>
        </div>
      ))}
    </nav>
  )
}
