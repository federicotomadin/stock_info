export type MacroInterpretation = 'risk_on' | 'risk_off'
export type MacroRegimeLabel = 'risk_on' | 'neutral' | 'risk_off'

export interface MacroWatchSignal {
  id: string
  label: string
  symbol: string | null
  probEnv?: string
  defaultProb: number
  interpretation: MacroInterpretation
  weight: number
  sectorBoostWhenAbove?: number
  sectorBoosts?: Record<string, number>
  sectorPenaltyWhenAbove?: number
  sectorPenalties?: Record<string, number>
  blockSectorsWhenAbove?: Record<string, number>
}

export interface MacroWatchlist {
  regimeThresholds: { riskOnScore: number; riskOffScore: number }
  signals: MacroWatchSignal[]
}

export interface MacroSignalReading {
  id: string
  label: string
  prob: number
  probPct: number
  source: 'env' | 'default' | 'alpaca' | 'manual'
  contribution: number
}

export interface MacroRegimeSnapshot {
  at: string
  enabled: boolean
  regime: MacroRegimeLabel
  score: number
  signals: MacroSignalReading[]
  summary: string
}

export interface MacroSectorView {
  boost: number
  block: boolean
  reason: string | null
}