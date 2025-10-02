import { NextRequest, NextResponse } from 'next/server'
import { supabaseFromRequest } from '@/lib/supabase-from-request'
import { getRedis } from '@/lib/redis'
import { generateRecommendations } from '@/lib/recommendations/engine'

// POST /api/recommendations/generate
// Triggers recommendation + signal generation for the authenticated user
export async function POST(req: NextRequest) {
  try {
    const db = supabaseFromRequest(req)
    const { data: me } = await db.auth.getUser()
    const uid = me.user?.id
    if (!uid) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 })

    const result = await generateRecommendations(uid)

    // Invalidate user caches
    try {
      const redis = getRedis()
      if (redis) {
        await Promise.allSettled([
          redis.del(`recs:feed:${uid}`),
          redis.del(`signals:feed:${uid}`),
          redis.del(`metrics:progress:${uid}`),
          redis.del(`metrics:progress:v2:${uid}`),
          redis.del(`strategy:summary:${uid}`),
          redis.del(`strategy:schedule:${uid}`)
        ])
      }
    } catch {}

    return NextResponse.json({ ok: true, data: result })
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: e?.message || 'Failed to generate recommendations' }, { status: 500 })
  }
}
