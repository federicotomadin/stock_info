export type AgentAggressiveness = 'conservative' | 'balanced' | 'aggressive'

export interface AgentAggressionTuning {
  level: AgentAggressiveness
  maxRsiForEntry: number
  maxMomentumMonthChange: number
  mrMarketDiscipline: boolean
  maxNewTradesPerRun: number
  supportFetchLimit: number
  buffettMinRoePct: number
}

const PRESETS: Record<AgentAggressiveness, Omit<AgentAggressionTuning, 'level'>> = {
  conservative: {
    maxRsiForEntry: 60,
    maxMomentumMonthChange: 32,
    mrMarketDiscipline: true,
    maxNewTradesPerRun: 1,
    supportFetchLimit: 8,
    buffettMinRoePct: 10,
  },
  balanced: {
    maxRsiForEntry: 75,
    maxMomentumMonthChange: 40,
    mrMarketDiscipline: true,
    maxNewTradesPerRun: 1,
    supportFetchLimit: 8,
    buffettMinRoePct: 8,
  },
  aggressive: {
    maxRsiForEntry: 80,
    maxMomentumMonthChange: 55,
    mrMarketDiscipline: false,
    maxNewTradesPerRun: 2,
    supportFetchLimit: 14,
    buffettMinRoePct: 4,
  },
}

function readLevel(): AgentAggressiveness {
  const raw = process.env.AGENT_AGGRESSIVENESS?.trim().toLowerCase()
  if (raw === 'conservative' || raw === 'low') return 'conservative'
  if (raw === 'balanced' || raw === 'normal' || raw === 'medium') return 'balanced'
  if (raw === 'aggressive' || raw === 'high') return 'aggressive'
  return 'balanced'
}

function envPositive(name: string): number | null {
  const value = Number(process.env[name])
  return Number.isFinite(value) && value > 0 ? value : null
}

function envBoolOverride(name: string): boolean | null {
  const raw = process.env[name]?.trim().toLowerCase()
  if (raw === 'true') return true
  if (raw === 'false') return false
  return null
}

/** Preset + optional per-field env overrides (explicit env wins). */
export function resolveAgentAggressionTuning(): AgentAggressionTuning {
  const level = readLevel()
  const preset = PRESETS[level]
  const mrOverride = envBoolOverride('AGENT_MR_MARKET_DISCIPLINE')

  return {
    level,
    maxRsiForEntry: envPositive('AGENT_MAX_RSI_FOR_ENTRY') ?? preset.maxRsiForEntry,
    maxMomentumMonthChange:
      envPositive('AGENT_MAX_MOMENTUM_MONTH_PCT') ?? preset.maxMomentumMonthChange,
    mrMarketDiscipline: mrOverride ?? preset.mrMarketDiscipline,
    maxNewTradesPerRun: envPositive('AGENT_MAX_NEW_TRADES_PER_RUN') ?? preset.maxNewTradesPerRun,
    supportFetchLimit: envPositive('AGENT_SUPPORT_FETCH_LIMIT') ?? preset.supportFetchLimit,
    buffettMinRoePct: envPositive('AGENT_BUFFETT_MIN_ROE') ?? preset.buffettMinRoePct,
  }
}