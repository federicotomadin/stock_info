import type {
  MacroRegimeLabel,
  MacroRegimeSnapshot,
  MacroSectorView,
  MacroSignalReading,
  MacroWatchSignal,
} from './types.js'
import { loadMacroWatchlist } from './loadWatchlist.js'
import { fetchEventYesProbability } from './alpacaEventQuote.js'

const TTL_MS = 30 * 60 * 1000
let cache: { at: number; snapshot: MacroRegimeSnapshot } | null = null

function normSector(sector: string | null): string {
  return (sector ?? '').trim().toLowerCase()
}

function parseEnvProb(name: string | undefined): number | null {
  if (!name?.trim()) return null
  const raw = process.env[name]?.trim()
  if (!raw) return null
  const value = Number(raw)
  if (!Number.isFinite(value)) return null
  if (value > 1) return Math.min(1, Math.max(0, value / 100))
  return Math.min(1, Math.max(0, value))
}

async function resolveSignalProb(signal: MacroWatchSignal): Promise<{ prob: number; source: MacroSignalReading['source'] }> {
  const fromEnv = parseEnvProb(signal.probEnv)
  if (fromEnv != null) return { prob: fromEnv, source: 'env' }

  if (signal.symbol) {
    const fromAlpaca = await fetchEventYesProbability(signal.symbol)
    if (fromAlpaca != null) return { prob: fromAlpaca, source: 'alpaca' }
  }

  const fallback = Math.min(1, Math.max(0, signal.defaultProb ?? 0.5))
  return { prob: fallback, source: 'default' }
}

function signalContribution(prob: number, signal: MacroWatchSignal): number {
  const centered = (prob - 0.5) * 2
  const signed = signal.interpretation === 'risk_on' ? centered : -centered
  return Number((signed * 40 * signal.weight).toFixed(2))
}

function labelRegime(score: number, riskOn: number, riskOff: number): MacroRegimeLabel {
  if (score >= riskOn) return 'risk_on'
  if (score <= riskOff) return 'risk_off'
  return 'neutral'
}

export async function getMacroRegimeSnapshot(force = false): Promise<MacroRegimeSnapshot> {
  const enabled = process.env.AGENT_MACRO_REGIME !== 'false'
  if (!enabled) {
    return {
      at: new Date().toISOString(),
      enabled: false,
      regime: 'neutral',
      score: 0,
      signals: [],
      summary: 'Macro régimen desactivado (AGENT_MACRO_REGIME=false).',
    }
  }

  const now = Date.now()
  if (!force && cache && now - cache.at < TTL_MS) return cache.snapshot

  const watch = loadMacroWatchlist()
  const readings: MacroSignalReading[] = []
  let score = 0

  for (const signal of watch.signals) {
    const { prob, source } = await resolveSignalProb(signal)
    const contribution = signalContribution(prob, signal)
    score += contribution
    readings.push({
      id: signal.id,
      label: signal.label,
      prob,
      probPct: Math.round(prob * 1000) / 10,
      source,
      contribution,
    })
  }

  score = Number(score.toFixed(2))
  const regime = labelRegime(score, watch.regimeThresholds.riskOnScore, watch.regimeThresholds.riskOffScore)
  const summary =
    regime === 'risk_on'
      ? `Sesgo macro risk-on (score ${score}). Favorece crecimiento / ciclicas si el sector lo permite.`
      : regime === 'risk_off'
        ? `Sesgo macro risk-off (score ${score}). Penaliza sectores sensibles al ciclo.`
        : `Macro neutro (score ${score}). Ranking sigue el screener.`

  const snapshot: MacroRegimeSnapshot = {
    at: new Date().toISOString(),
    enabled: true,
    regime,
    score,
    signals: readings,
    summary,
  }
  cache = { at: now, snapshot }
  return snapshot
}

export function macroSectorView(sector: string | null, snapshot: MacroRegimeSnapshot): MacroSectorView {
  if (!snapshot.enabled) return { boost: 0, block: false, reason: null }

  const norm = normSector(sector)
  if (!norm) return { boost: 0, block: false, reason: null }

  let boost = 0
  const watch = loadMacroWatchlist()
  const byId = new Map(watch.signals.map((s) => [s.id, s]))

  for (const reading of snapshot.signals) {
    const signal = byId.get(reading.id)
    if (!signal) continue
    const prob = reading.prob

    if (signal.blockSectorsWhenAbove) {
      const threshold = signal.blockSectorsWhenAbove[norm]
      if (threshold != null && prob >= threshold) {
        return {
          boost: 0,
          block: true,
          reason: `${signal.label}: yes ≈ ${reading.probPct}% (bloqueo sector ${sector}).`,
        }
      }
    }

    if (signal.sectorBoostWhenAbove != null && prob >= signal.sectorBoostWhenAbove && signal.sectorBoosts?.[norm]) {
      boost += signal.sectorBoosts[norm]!
    }
    if (signal.sectorPenaltyWhenAbove != null && prob >= signal.sectorPenaltyWhenAbove && signal.sectorPenalties?.[norm]) {
      boost += signal.sectorPenalties[norm]!
    }
  }

  if (snapshot.regime === 'risk_off' && boost > 0) {
    boost = Math.min(boost, boost * 0.5 + 3)
  }

  return {
    boost: Number(boost.toFixed(1)),
    block: false,
    reason: boost !== 0 ? `Ajuste macro sector ${sector}: ${boost > 0 ? '+' : ''}${boost} en ranking.` : null,
  }
}

export function trendLabelMacroAdjust(trendLabel: string, regime: MacroRegimeLabel): number {
  if (regime === 'neutral') return 0
  if (regime === 'risk_on' && trendLabel === 'Momentum') return 6
  if (regime === 'risk_on' && trendLabel === 'Early breakout') return 4
  if (regime === 'risk_off' && trendLabel === 'Momentum') return -8
  if (regime === 'risk_off' && (trendLabel === 'Pullback bounce' || trendLabel === 'Reversal')) return 4
  return 0
}