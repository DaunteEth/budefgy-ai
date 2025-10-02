import { NextRequest } from 'next/server'

// Delegate /api/signals -> /api/signals/feed for compatibility
export async function GET(req: NextRequest) {
  const res = await fetch(new URL('/api/signals/feed', req.url), { headers: { 'cache-control': 'no-store' } })
  const text = await res.text()
  return new Response(text, { status: res.status, headers: { 'Content-Type': 'application/json' } })
}
