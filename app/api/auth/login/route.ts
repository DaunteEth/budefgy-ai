import { NextResponse } from 'next/server'
import { supabaseAnon } from '@/lib/db'

export async function POST(req: Request) {
  try {
    const form = await req.formData()
    const email = String(form.get('email') || '')
    const password = String(form.get('password') || '')
    if (!email || !password) return NextResponse.json({ error: 'Email and password required' }, { status: 400 })
    const sb = supabaseAnon()
    const { error } = await sb.auth.signInWithPassword({ email, password })
    if (error) return NextResponse.json({ error: error.message }, { status: 400 })
    return NextResponse.redirect(new URL('/dashboard', req.url))
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : 'Unknown error'
    return NextResponse.json({ error: msg }, { status: 500 })
  }
}
