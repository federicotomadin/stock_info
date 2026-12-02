import { RECOMMENDATION_GUARDS } from '../../shared/trendAnalysisConstants.js'
import { queryScreener } from '../db/queries.js'
import { isEntryLabel } from '../agent/scan.js'

export interface TrendMoverRow {
  symbol: string
  name: string
  trendLabel: string
  dayChange: number | null
  monthChange: number | null
  yearChange: number | null
  trendScore: number
}

/** Top movers con señal de entrada del agente; ordenados por impulso reciente (1M). */
export async function getTop10TrendMovers(): Promise<TrendMoverRow[]> {
  const { data } = await queryScreener({
    limit: 300,
    sort: 'month',
    dir: 'desc',
    minMarketCap: RECOMMENDATION_GUARDS.minMarketCapUsd,
  })

  return data
    .filter(
      (row) =>
        isEntryLabel(row.trendLabel) &&
        Number.isFinite(row.monthChange) &&
        (row.monthChange ?? 0) > 0
    )
    .slice(0, 10)
    .map((row) => ({
      symbol: row.symbol,
      name: row.name,
      trendLabel: row.trendLabel,
      dayChange: row.dayChange,
      monthChange: row.monthChange,
      yearChange: row.yearChange,
      trendScore: row.trendScore,
    }))
}