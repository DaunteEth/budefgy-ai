import * as React from "react"

import { cn } from "@/lib/utils"

export function DashboardShell({
  className,
  children,
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "flex w-full flex-col gap-6",
        "px-4 pb-10 pt-6 sm:px-6 lg:px-10",
        className
      )}
    >
      {children}
    </div>
  )
}

export function DashboardHeader({
  title,
  description,
  actions,
  className,
}: {
  title: string
  description?: string
  actions?: React.ReactNode
  className?: string
}) {
  return (
    <div
      className={cn(
        "flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between",
        className
      )}
    >
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
          {title}
        </h1>
        {description ? (
          <p className="max-w-3xl text-sm text-muted-foreground sm:text-base">
            {description}
          </p>
        ) : null}
      </div>
      {actions ? <div className="flex items-center gap-2">{actions}</div> : null}
    </div>
  )
}

export function DashboardSection({
  title,
  description,
  children,
  className,
  heading,
}: {
  title?: string
  description?: string
  heading?: React.ReactNode
  children: React.ReactNode
  className?: string
}) {
  return (
    <section
      className={cn(
        "rounded-xl border border-border bg-card/40 backdrop-blur-sm",
        "shadow-sm",
        className
      )}
    >
      {(title || description || heading) && (
        <div className="flex flex-col gap-1 border-b border-border/80 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            {title ? (
              <h2 className="text-base font-semibold text-foreground sm:text-lg">
                {title}
              </h2>
            ) : null}
            {description ? (
              <p className="text-sm text-muted-foreground">{description}</p>
            ) : null}
          </div>
          {heading ?? null}
        </div>
      )}
      <div className="px-6 py-5">{children}</div>
    </section>
  )
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string
  description?: string
  action?: React.ReactNode
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border/60 bg-muted/30 px-6 py-12 text-center">
      <h3 className="text-base font-medium text-foreground">{title}</h3>
      {description ? (
        <p className="text-sm text-muted-foreground">{description}</p>
      ) : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  )
}
