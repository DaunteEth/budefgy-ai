import { NextRequest, NextResponse } from 'next/server'
import { supabaseFromRequest } from '@/lib/supabase-from-request'
import { createLinkToken } from '@/lib/plaid/link-token'

export async function POST(req: NextRequest) {
  try {
    const db = supabaseFromRequest(req)
    const { data: me } = await db.auth.getUser()
    if (!me.user) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 })

    const redirectUri = process.env.NEXT_PUBLIC_APP_URL ? `${process.env.NEXT_PUBLIC_APP_URL}/dashboard` : undefined
    const { link_token } = await createLinkToken({ userId: me.user.id, redirectUri })

    return NextResponse.json({ ok: true, data: { link_token } })
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: e?.message || 'Failed to create link token' }, { status: 400 })
  }
}
