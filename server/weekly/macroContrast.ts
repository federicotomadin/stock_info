import { fetchFundamentalsBundleCached } from '../fundamentals.js'
import { extractFundamentalMetrics } from '../agent/fundamentalsBrief.js'
import { describeMacroFit, type MacroStockFit } from '../macro/stockFit.js'
import type { MacroRegimeSnapshot } from '../macro/types.js'
import type { TrendMoverRow } from './topMovers.js'

export interface TopMoverWithMacro extends TrendMoverRow {
  sector: string | null
  fit: MacroStockFit
  note: string
}

export async function enrichTopMoversWithMacro(
  movers: TrendMoverRow[],
  macro: MacroRegimeSnapshot | null
): Promise<TopMoverWithMacro[]> {
  if (!macro?.enabled) {
    return movers.map((row) => ({
      ...row,
      sector: null,
      fit: 'neutral',
      note: 'Macro desactivado.',
    }))
  }

  const out: TopMoverWithMacro[] = []
  for (const row of movers) {
    let sector: string | null = null
    try {
      const bundle = await fetchFundamentalsBundleCached(row.symbol)
      sector = extractFundamentalMetrics(bundle).sector
    } catch {
      sector = null
    }
    const { fit, note } = describeMacroFit(sector, row.trendLabel, macro)
    out.push({ ...row, sector, fit, note })
  }
  return out
}