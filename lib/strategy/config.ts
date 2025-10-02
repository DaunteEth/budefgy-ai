import { supabaseAdmin } from '@/lib/supabase'
import { getRedis } from '@/lib/redis'

export type StrategyRoutingPrefs = {
  strategy: 'hybrid' | 'avalanche' | 'minimums'
  soon_window_days: number
  cycle: {
    start_day: number
    frequency: 'monthly' | 'biweekly' | 'weekly'
  }
}

export type StrategyRiskGuardrails = {
  buffer_target: number
  high_apr_threshold: number
}

export type StrategyVehiclePrefs = {
  use_yield_sweeps: boolean
  active_vehicle?: 'none' | 'iul'
  iul?: {
    enabled: boolean
    crediting_rate: number // annual decimal, e.g., 0.08 for 8%
    borrow_rate: number    // annual decimal, e.g., 0.03 for 3%
    auto_route_income: boolean // route income to the reserve then borrow back to pay expenses
    spread_min: number     // minimum annual spread to act/show recommendations (e.g., 0.05)
    borrow_minimums?: boolean // optionally borrow for minimums as well as extra
    max_monthly_leverage_ratio?: number // borrow up to N * surplus for extra payments (default 1.0)
  }
}

export type StrategyConfig = {
  routing_prefs: StrategyRoutingPrefs
  risk_guardrails: StrategyRiskGuardrails
  vehicle_prefs: StrategyVehiclePrefs
}

export const defaultStrategyConfig: StrategyConfig = {
  routing_prefs: { strategy: 'hybrid', soon_window_days: 7, cycle: { start_day: 1, frequency: 'monthly' } },
  risk_guardrails: { buffer_target: 1000, high_apr_threshold: 0.15 },
  vehicle_prefs: {
    use_yield_sweeps: false,
    active_vehicle: 'iul',
    iul: { enabled: true, crediting_rate: 0.08, borrow_rate: 0.03, auto_route_income: true, spread_min: 0.05, borrow_minimums: false, max_monthly_leverage_ratio: 1.0 }
  }
}

type StrategyConfigRow = {
  routing_prefs?: Partial<StrategyRoutingPrefs> | null
  risk_guardrails?: Partial<StrategyRiskGuardrails> | null
  vehicle_prefs?: Partial<StrategyVehiclePrefs> & {
    iul?: Partial<NonNullable<StrategyVehiclePrefs['iul']>> | null
  } | null
}

export function mergeStrategyConfig(row?: StrategyConfigRow | null): StrategyConfig {
  const base = defaultStrategyConfig
  const routing = row?.routing_prefs ?? null
  const risk = row?.risk_guardrails ?? null
  const vehicle = row?.vehicle_prefs ?? null
  const baseVehicle = base.vehicle_prefs
  const incomingIul = vehicle?.iul ?? null
  return {
    routing_prefs: {
      ...base.routing_prefs,
      ...(routing ?? {}),
      cycle: {
        ...base.routing_prefs.cycle,
        ...(routing?.cycle ?? {}),
      },
    },
    risk_guardrails: {
      ...base.risk_guardrails,
      ...(risk ?? {}),
    },
    vehicle_prefs: {
      ...baseVehicle,
      ...(vehicle ?? {}),
      iul: baseVehicle.iul
        ? {
            ...baseVehicle.iul,
            ...(incomingIul ?? {}),
          }
        : incomingIul ?? undefined,
    },
  }
}

export async function getStrategyConfig(userId: string): Promise<StrategyConfig> {
  const cacheKey = `strategy:config:${userId}`
  const redis = getRedis()
  if (redis) {
    try {
      const cached = await redis.get<string>(cacheKey)
      if (cached) return JSON.parse(cached) as StrategyConfig
    } catch {}
  }

  const sb = supabaseAdmin()
  const { data, error } = await sb.from('strategy_config').select('*').eq('user_id', userId).maybeSingle()
  let result: StrategyConfig
  if (error && error.code !== 'PGRST116') {
    console.warn('[strategy_config] load failed, using defaults', error.message)
  }

  result = mergeStrategyConfig(data as StrategyConfigRow | null)

  if (redis) {
    try { await redis.set(cacheKey, JSON.stringify(result), { ex: 300 }) } catch {}
  }
  return result
}
