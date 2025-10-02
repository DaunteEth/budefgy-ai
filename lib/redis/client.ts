import { Redis } from '@upstash/redis'

let client: Redis | null = null
export function getRedis() {
  if (client) return client
  const url = process.env.REDIS_REST_URL
  const token = process.env.REDIS_REST_TOKEN
  if (!url || !token) return null
  client = new Redis({ url, token })
  return client
}
