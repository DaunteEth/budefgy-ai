import { Redis } from '@upstash/redis'

let client: Redis | null = null

export function getRedis(): Redis | null {
  if (client) return client
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.REDIS_REST_URL
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.REDIS_REST_TOKEN
  if (!url || !token) return null // allow graceful absence
  client = new Redis({ url, token })
  return client
}

/**
 * Simple distributed lock using Upstash Redis.
 * - Attempts SET NX EX; if lock not acquired, it no-ops (returns undefined).
 * - On success, runs fn and releases lock atomically (compare-and-del via EVAL) when done.
 */
export async function withLock<T>(key: string, ttlSeconds: number, fn: () => Promise<T>): Promise<T | undefined> {
  const redis = getRedis()
  if (!redis) return fn()
  const owner = cryptoRandom()
  const setRes = await redis.set(key, owner, { nx: true, ex: ttlSeconds }).catch(() => null)
  if (setRes !== 'OK') return undefined
  try {
    const result = await fn()
    return result
  } finally {
    // Best-effort atomic release
    try {
      const script = "if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) else return 0 end"
      await (redis as any).eval(script, [key], [owner])
    } catch {
      try {
        const v = await redis.get<string>(key)
        if (v === owner) await redis.del(key)
      } catch {}
    }
  }
}

function cryptoRandom(): string {
  try {
    // Node 18+ has crypto.randomUUID
    // eslint-disable-next-line @typescript-eslint/ban-ts-comment
    // @ts-ignore
    if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID()
  } catch {}
  return Math.random().toString(36).slice(2) + Date.now().toString(36)
}
