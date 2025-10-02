import type { StrategyConfig } from '@/lib/strategy/config'
import type { FinancialState, StrategyEvaluation } from '@/lib/strategy/types'
import { evaluateMinimums } from '@/lib/strategy/simulators/minimums'
import { evaluateAvalanche } from '@/lib/strategy/simulators/avalanche'
import { evaluateHybrid } from '@/lib/strategy/simulators/hybrid'

export function evaluateStrategy(state: FinancialState, cfg: StrategyConfig): StrategyEvaluation {
  const choice = cfg?.routing_prefs?.strategy || 'hybrid'
  if (choice === 'minimums') return evaluateMinimums(state)
  if (choice === 'avalanche') return evaluateAvalanche(state)
  return evaluateHybrid(state, cfg)
}
