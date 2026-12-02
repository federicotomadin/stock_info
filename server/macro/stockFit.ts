import type { MacroRegimeSnapshot } from './types.js'
import { macroSectorView, trendLabelMacroAdjust } from './regime.js'

export type MacroStockFit = 'alineado' | 'neutral' | 'en_contra'

export function describeMacroFit(
  sector: string | null,
  trendLabel: string,
  macro: MacroRegimeSnapshot
): { fit: MacroStockFit; note: string } {
  const view = macroSectorView(sector, macro)
  if (view.block && view.reason) {
    return { fit: 'en_contra', note: view.reason }
  }

  const trendAdj = trendLabelMacroAdjust(trendLabel, macro.regime)
  const combined = view.boost + trendAdj
  const sectorPart = sector ? `${sector}` : 'sector n/d'
  const regimePart = `régimen ${macro.regime}`

  if (combined >= 6) {
    return {
      fit: 'alineado',
      note: `${trendLabel} + ${sectorPart} encajan con ${regimePart} (ajuste +${combined.toFixed(0)}).`,
    }
  }
  if (combined <= -6) {
    return {
      fit: 'en_contra',
      note: `${trendLabel} en ${sectorPart} choca con ${regimePart} (ajuste ${combined.toFixed(0)}).`,
    }
  }
  return {
    fit: 'neutral',
    note: `${sectorPart} · ${trendLabel}: sin sesgo macro fuerte (${combined >= 0 ? '+' : ''}${combined.toFixed(0)}).`,
  }
}