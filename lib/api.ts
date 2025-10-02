'use client'
import { supabaseBrowser } from '@/lib/supabase-browser'

export async function apiJson<T>(url: string, init?: RequestInit): Promise<T> {
  const sb = supabaseBrowser()
  const { data } = await sb.auth.getSession()
  const token = data.session?.access_token
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(init?.headers as any),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  }
  const res = await fetch(url, { ...init, headers, cache: 'no-store', credentials: 'include' })
  if (!res.ok) {
    let err: any
    try { err = await res.json() } catch { err = { error: res.statusText } }
    throw new Error(err?.error || 'Request failed')
  }
  if (res.status === 204) return undefined as T
  const text = await res.text()
  if (!text) return undefined as T
  try {
    return JSON.parse(text) as T
  } catch (e) {
    throw new Error('Failed to parse response JSON')
  }
}
