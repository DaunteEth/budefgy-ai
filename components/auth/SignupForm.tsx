"use client"

import { useState } from 'react'

import { supabaseBrowser } from '@/lib/supabase-browser'
import { Button, Input, Label } from '@/components/ui'

export default function SignupForm() {
  const sb = supabaseBrowser()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [ok, setOk] = useState<string | null>(null)

  const onSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    setError(null)
    setOk(null)
    setLoading(true)
    const { error } = await sb.auth.signUp({ email, password })
    setLoading(false)
    if (error) setError(error.message)
    else setOk('Check your email to confirm your account, then sign in.')
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="signup-email">Email</Label>
        <Input
          id="signup-email"
          type="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          required
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="signup-password">Password</Label>
        <Input
          id="signup-password"
          type="password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          required
        />
      </div>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {ok ? <p className="text-sm text-emerald-600">{ok}</p> : null}
      <Button type="submit" disabled={loading} className="w-full">
        {loading ? 'Creating…' : 'Create account'}
      </Button>
    </form>
  )
}
