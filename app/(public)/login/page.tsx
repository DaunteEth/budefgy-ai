'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'

import { supabaseBrowser } from '@/lib/supabase-browser'
import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Input, Separator } from '@/components/ui'

export default function LoginPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const router = useRouter()

  async function signInOAuth(provider: 'github' | 'google') {
    setError(null)
    try {
      const sb = supabaseBrowser()
      const redirectTo = `${window.location.origin}/auth/callback`
      const { error } = await sb.auth.signInWithOAuth({ provider, options: { redirectTo } })
      if (error) setError(error.message)
    } catch (err) {
      setError((err as Error)?.message || 'OAuth sign-in failed')
    }
  }

  async function signInEmail(event: React.FormEvent) {
    event.preventDefault()
    setLoading(true)
    setError(null)
    try {
      const sb = supabaseBrowser()
      const { error } = await sb.auth.signInWithPassword({ email, password })
      if (error) {
        setError(error.message)
        return
      }
      router.replace('/dashboard')
    } catch (err) {
      setError((err as Error)?.message || 'Sign-in failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-muted/40 px-4 py-16">
      <Card className="w-full max-w-md border-border/70">
        <CardHeader className="space-y-2">
          <CardTitle className="text-2xl font-semibold">Welcome to Budgefy</CardTitle>
          <CardDescription>Sign in to access your financial strategy workspace.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="grid gap-2">
            <Button variant="outline" onClick={() => signInOAuth('github')} className="w-full">
              Continue with GitHub
            </Button>
            <Button variant="outline" onClick={() => signInOAuth('google')} className="w-full">
              Continue with Google
            </Button>
          </div>
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Separator className="flex-1" />
            or
            <Separator className="flex-1" />
          </div>
          <form className="space-y-4" onSubmit={signInEmail}>
            <div className="space-y-2">
              <Input
                type="email"
                placeholder="name@email.com"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
              />
            </div>
            <div className="space-y-2">
              <Input
                type="password"
                placeholder="Password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
              />
            </div>
            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? 'Signing in…' : 'Sign in'}
            </Button>
          </form>
          {error ? <p className="text-sm text-destructive">{error}</p> : null}
          <p className="text-sm text-muted-foreground">
            Need an account?{' '}
            <Link href="/signup" className="font-medium text-primary hover:underline">
              Create one
            </Link>
          </p>
        </CardContent>
      </Card>
    </main>
  )
}
