'use client'
import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { supabaseBrowser } from '@/lib/supabase-browser'

export default function AuthCallback() {
  const router = useRouter()
  useEffect(() => {
    const run = async () => {
      const sb = supabaseBrowser()
      // Ensure session is resolved then redirect
      await sb.auth.getSession()
      const dest = sessionStorage.getItem('postAuthReturn') || '/dashboard'
      sessionStorage.removeItem('postAuthReturn')
      router.replace(dest)
    }
    run()
  }, [router])
  return <main className="p-6">Signing you in…</main>
}
