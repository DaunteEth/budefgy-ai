import Link from 'next/link'

import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui'

export default function PublicLanding() {
  return (
    <main className="flex min-h-screen flex-col bg-gradient-to-br from-slate-950 via-slate-900 to-slate-800 text-slate-100">
      <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center px-6 py-20">
        <div className="space-y-6 text-center">
          <span className="inline-flex items-center rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs font-medium uppercase tracking-widest text-indigo-200">
            Budgefy preview
          </span>
          <h1 className="text-4xl font-semibold tracking-tight text-white sm:text-5xl">
            Your financial co-pilot for debt payoff and cash flow clarity
          </h1>
          <p className="mx-auto max-w-2xl text-base text-white/70 sm:text-lg">
            Link accounts, map recurring cash flows, and receive actionable recommendations that respect your strategy guardrails.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <Button size="lg" asChild>
              <Link href="/login">Sign in</Link>
            </Button>
            <Button size="lg" variant="outline" asChild>
              <Link href="/signup">Get started free</Link>
            </Button>
          </div>
        </div>

        <div className="mt-16 grid gap-6 sm:grid-cols-2">
          <Card className="border-white/10 bg-white/5 text-left">
            <CardHeader>
              <CardTitle className="text-white">Demo workspace</CardTitle>
              <CardDescription className="text-white/70">
                Explore a sample tenant with preloaded data to see Budgefy in action.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <Button asChild variant="secondary" className="w-full bg-white text-slate-900 hover:bg-slate-200">
                <Link href={`/dashboard?userId=${encodeURIComponent('demo-user-1')}`}>
                  Open demo dashboard
                </Link>
              </Button>
            </CardContent>
          </Card>

          <Card className="border-white/10 bg-white/5 text-left">
            <CardHeader>
              <CardTitle className="text-white">API-first architecture</CardTitle>
              <CardDescription className="text-white/70">
                Explore REST endpoints and Redis-backed caching powering the automation engine.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 text-sm text-white/70">
              <p>• `/api/recommendations/generate` — regenerate personalized tasks.</p>
              <p>• `/api/metrics/progress` — fetch progress metrics cached for 60s.</p>
              <p>• `/api/plaid/*` — manage account syncing through Upstash locks.</p>
            </CardContent>
          </Card>
        </div>
      </div>
    </main>
  )
}
