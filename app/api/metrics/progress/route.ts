import { NextRequest, NextResponse } from 'next/server'
import { supabaseFromRequest } from '@/lib/supabase-from-request'
import { getRedis } from '@/lib/redis'

// Aggregates recommendation status counts and returns a UI-friendly payload.
// Also caches in Redis to reduce load on repeated dashboard visits.
export async function GET(req: NextRequest) {
  try {
    const db = supabaseFromRequest(req)
    const { data: me } = await db.auth.getUser()
    const userId = me.user?.id
    if (!userId) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 })

    // Cache key versioned to invalidate old structure (v2 includes signals data)
    const cacheKey = `metrics:progress:v2:${userId}`
    const redis = getRedis()
    if (redis) {
      try {
        const cached = await redis.get<string>(cacheKey)
        if (cached) return new Response(cached, { status: 200, headers: { 'Content-Type': 'application/json' } })
      } catch {}
    }

    // Initialize default response structure
    const signalCounts = { open: 0, acknowledged: 0, resolved: 0 }
    const recoCounts = { pending: 0, shown: 0, accepted: 0, dismissed: 0, expired: 0 }

    // Fetch signals status and aggregate in-memory
    const { data: signalsData, error: signalsError } = await db
      .from('signals')
      .select('status')
      .eq('user_id', userId)

    // Don't fail if signals query fails, just log it
    if (signalsError) {
      console.error('Signals query failed:', signalsError.message)
    } else {
      for (const row of signalsData || []) {
        const s = String((row as any).status || '')
        if (s === 'open') signalCounts.open++
        else if (s === 'acknowledged') signalCounts.acknowledged++
        else if (s === 'resolved') signalCounts.resolved++
      }
    }

    // Fetch recommendations status and aggregate in-memory
    const { data: recoData, error: recoError } = await db
      .from('recommendations')
      .select('status')
      .eq('user_id', userId)

    // Don't fail if recommendations query fails, just log it
    if (recoError) {
      console.error('Recommendations query failed:', recoError.message)
    } else {
      for (const row of recoData || []) {
        const s = String((row as any).status || '')
        if (s === 'pending') recoCounts.pending++
        else if (s === 'shown') recoCounts.shown++
        else if (s === 'accepted') recoCounts.accepted++
        else if (s === 'dismissed') recoCounts.dismissed++
        else if (s === 'expired') recoCounts.expired++
      }
    }

    // Provide structure matching ProgressMetrics type - always return valid structure
    const ui = {
      signals: {
        open: signalCounts.open,
        acknowledged: signalCounts.acknowledged,
        resolved: signalCounts.resolved,
      },
      recommendations: {
        pending: recoCounts.pending,
        shown: recoCounts.shown,
        completed: recoCounts.accepted,
        dismissed: recoCounts.dismissed,
        snoozed: recoCounts.expired,
      },
    }

    const payload = JSON.stringify({ ok: true, data: ui })
    if (redis) { try { await redis.set(cacheKey, payload, { ex: 60 }) } catch {} }
    return new Response(payload, { status: 200, headers: { 'Content-Type': 'application/json' } })
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: e?.message || 'Failed to load metrics' }, { status: 500 })
  }
}
