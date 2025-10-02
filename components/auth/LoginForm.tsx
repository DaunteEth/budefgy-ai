"use client"
import { useState } from 'react'
import { supabaseBrowser } from '@/lib/supabase-browser'

export default function LoginForm() {
  const sb = supabaseBrowser()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setLoading(true)
    const { error } = await sb.auth.signInWithPassword({ email, password })
    setLoading(false)
    if (error) setError(error.message)
    else window.location.assign('/dashboard')
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <div>
        <label className="block text-sm font-medium">Email</label>
        <input className="border px-3 py-2 w-full" type="email" value={email} onChange={e=>setEmail(e.target.value)} required />
      </div>
      <div>
        <label className="block text-sm font-medium">Password</label>
        <input className="border px-3 py-2 w-full" type="password" value={password} onChange={e=>setPassword(e.target.value)} required />
      </div>
      {error && <p className="text-red-600 text-sm">{error}</p>}
      <button className="bg-black text-white px-4 py-2" disabled={loading}>
        {loading ? 'Signing in…' : 'Sign In'}
      </button>
    </form>
  )
}
