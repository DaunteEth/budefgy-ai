'use client'
import { useEffect, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { supabaseBrowser } from '@/lib/supabase-browser'

export default function CallbackClient() {
  const router = useRouter()
  const params = useSearchParams()
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const error_desc = params.get('error_description') || params.get('error')
    if (error_desc) {
      setError(error_desc)
      return
    }
    ;(async () => {
      try {
        const sb = supabaseBrowser()
        const code = params.get('code')
        // Handle implicit grant hash tokens if present
        const hash = typeof window !== 'undefined' ? window.location.hash : ''
        const hashParams = new URLSearchParams(hash.startsWith('#') ? hash.slice(1) : hash)
        const access_token = hashParams.get('access_token')
        const refresh_token = hashParams.get('refresh_token')
        if (access_token && refresh_token) {
          const { error } = await sb.auth.setSession({ access_token, refresh_token })
          if (error) throw error
        } else if (code) {
          const { error } = await sb.auth.exchangeCodeForSession(code)
          if (error) throw error
        } else {
          setError('Missing auth response')
          return
        }
        // Give the client a brief moment to propagate session
        await new Promise((r) => setTimeout(r, 300))
        router.replace('/dashboard')
      } catch (e: any) {
        setError(e?.message || 'OAuth callback failed')
      }
    })()
  }, [params, router])

  return (
    <main className="max-w-md mx-auto p-6 space-y-4">
      <h1 className="text-xl font-semibold">Signing you in…</h1>
      {error && <p className="text-red-600 text-sm">{error}</p>}
    </main>
  )
}
