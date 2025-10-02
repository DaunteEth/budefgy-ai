import 'server-only'
import { createClient } from '@supabase/supabase-js'
import type { NextRequest } from 'next/server'
import type { Database } from '@/lib/database.types'

export function supabaseFromRequest(req: NextRequest) {
  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL
  const anon = process.env.SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !anon) throw new Error('Missing SUPABASE_URL/ANON for server request auth')
  const authz = req.headers.get('authorization') || req.headers.get('Authorization') || ''
  let token = authz.startsWith('Bearer ') ? authz.slice(7) : undefined
  if (!token) {
    const cookie = req.headers.get('cookie') || ''
    if (cookie) {
      const parts = cookie.split(';').map(s => s.trim())
      for (const p of parts) {
        const [k, ...rest] = p.split('=')
        if (!k) continue
        const name = k.trim()
        const rawVal = decodeURIComponent(rest.join('=') || '')
        // Direct access-token cookie variants
        if (name === 'sb-access-token' || name.endsWith('-access-token') || name.includes('sb-access-token')) {
          token = rawVal
          break
        }
        // Supabase v2 cookie: sb-{project-ref}-auth-token (JSON string with access_token)
        if (name.startsWith('sb-') && name.endsWith('-auth-token')) {
          try {
            const obj = JSON.parse(rawVal)
            if (obj && typeof obj === 'object' && typeof obj.access_token === 'string' && obj.access_token) {
              token = obj.access_token
              break
            }
          } catch {}
        }
      }
    }
  }
  return createClient<Database>(url, anon, {
    global: { headers: token ? { Authorization: `Bearer ${token}` } : {} },
    auth: { persistSession: false, autoRefreshToken: false },
  })
}
