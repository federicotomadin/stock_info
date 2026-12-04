import { callAiAnalysis, hasAnyAiKey } from '../ai.js'
import { fetchCompanyProfile } from '../companyProfile.js'
import { fetchFundamentalsBundleCached } from '../fundamentals.js'
import { queryScreener } from '../db/queries.js'
import { getPositions } from '../broker/index.js'
import { toTickerSymbol } from '../broker/symbols.js'
import { getMacroRegimeSnapshot } from '../macro/regime.js'
import { describeMacroFit } from '../macro/stockFit.js'
import { AGENT_CONFIG } from './config.js'
import { extractFundamentalMetrics, formatFundamentalsBrief } from './fundamentalsBrief.js'
import { findOpenTrade } from './journal.js'

const usd = (value: number | null | undefined): string =>
  Number.isFinite(value)
    ? `US$${value!.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
    : '—'

interface PositionBlock {
  symbol: string
  name: string
  quantity: number
  marketValue: number
  avgCost: number | null
  marketPrice: number | null
  trendLabel: string | null
  business: string
  fundamentals: string
  agentReason: string
  stop: number | null
  takeProfit: number | null
  macroNote: string
}

function positionValue(qty: number, px: number | null, avg: number | null): number {
  const price = px ?? avg ?? 0
  return qty > 0 && price > 0 ? qty * price : 0
}

async function trendLabelFor(symbol: string): Promise<string | null> {
  try {
    const { data } = await queryScreener({ search: symbol, limit: 10 })
    const row = data.find((item) => toTickerSymbol(item.symbol) === toTickerSymbol(symbol))
    return row?.trendLabel ?? null
  } catch {
    return null
  }
}

function templateThesis(block: PositionBlock): string {
  const parts = [
    block.trendLabel ? `Señal técnica del screener: ${block.trendLabel}.` : '',
    block.agentReason ? `Motivo de entrada del agente: ${block.agentReason}.` : '',
    block.macroNote,
    block.stop != null ? `Stop en ${usd(block.stop)}` : '',
    block.takeProfit != null ? `objetivo ${usd(block.takeProfit)}` : '',
  ].filter(Boolean)
  return parts.join(' ') || 'Posición abierta por el agente automático (paper).'
}

async function aiTheses(blocks: PositionBlock[]): Promise<Map<string, string>> {
  const out = new Map<string, string>()
  if (!blocks.length) return out
  if (!hasAnyAiKey() || process.env.AGENT_DAILY_POSITIONS_AI === 'false') {
    for (const block of blocks) out.set(block.symbol, templateThesis(block))
    return out
  }

  const payload = blocks
    .map(
      (b) =>
        `${b.symbol} (${b.name}):
Negocio: ${b.business.slice(0, 500)}
Fundamentales: ${b.fundamentals.replace(/\n/g, '; ')}
Técnico/agente: ${templateThesis(b)}`
    )
    .join('\n\n')

  const prompt = [
    'Escribís el cierre diario de un cuenta paper long-only. Para CADA ticker, un párrafo en español (3–4 oraciones):',
    '1) A qué se dedica la empresa (simple).',
    '2) Por qué encaja con los fundamentales y la señal que pasó el agente (sin hype).',
    '3) Riesgo principal en una frase.',
    'No prometas retornos. No digas "compren". Es informe educativo, no asesoramiento.',
    'Respondé JSON único: {"positions":[{"symbol":"TICKER","paragraph":"..."}]}',
    payload,
  ].join('\n')

  try {
    const { rawText } = await callAiAnalysis(prompt)
    const parsed = JSON.parse(rawText.replace(/^```json\n?|\n?```$/g, '')) as {
      positions?: Array<{ symbol?: string; paragraph?: string }>
    }
    for (const item of parsed.positions ?? []) {
      const sym = item.symbol?.trim().toUpperCase()
      const para = item.paragraph?.trim()
      if (sym && para) out.set(sym, para)
    }
  } catch {
    /* fallback below */
  }

  for (const block of blocks) {
    if (!out.has(block.symbol)) out.set(block.symbol, templateThesis(block))
  }
  return out
}

export async function buildOpenPositionsBriefHtml(): Promise<string> {
  if (process.env.AGENT_DAILY_POSITIONS_BRIEF === 'false') return ''

  const [positions, macro] = await Promise.all([
    getPositions(),
    process.env.AGENT_MACRO_REGIME !== 'false' ? getMacroRegimeSnapshot() : Promise.resolve(null),
  ])

  const dust = AGENT_CONFIG.dustPositionUsd
  const held = positions.filter((p) => positionValue(p.quantity, p.marketPrice, p.avgCost) >= dust)
  if (!held.length) {
    return `
      <h3>Posiciones abiertas del agente</h3>
      <p style="color:#666;">No hay posiciones relevantes en paper (por encima de US$${dust}).</p>`
  }

  const blocks: PositionBlock[] = []
  for (const pos of held) {
    const symbol = toTickerSymbol(pos.symbol)
    const trade = await findOpenTrade(symbol)
    let business = 'Descripción no disponible.'
    let displayName = symbol
    let fundamentals = ''
    let sector: string | null = null

    try {
      const profile = await fetchCompanyProfile(symbol, undefined)
      if (profile?.companyName) displayName = profile.companyName
      if (profile?.businessSummary) business = profile.businessSummary
      else if (profile?.companyName) business = `${profile.companyName} (${profile.sector ?? 'sector n/d'}).`
    } catch {
      /* keep default */
    }

    try {
      const bundle = await fetchFundamentalsBundleCached(symbol)
      fundamentals = formatFundamentalsBrief(bundle)
      sector = extractFundamentalMetrics(bundle).sector
    } catch {
      fundamentals = 'Fundamentales no disponibles (FMP/Finnhub).'
    }

    const trendLabel = await trendLabelFor(symbol)
    const macroNote =
      macro?.enabled && sector
        ? describeMacroFit(sector, trendLabel ?? 'Neutral', macro).note
        : macro?.enabled
          ? `Macro régimen: ${macro.regime}.`
          : ''

    blocks.push({
      symbol,
      name: displayName,
      quantity: pos.quantity,
      marketValue: positionValue(pos.quantity, pos.marketPrice, pos.avgCost),
      avgCost: pos.avgCost,
      marketPrice: pos.marketPrice,
      trendLabel,
      business,
      fundamentals,
      agentReason: trade?.reason ?? '',
      stop: trade?.stopLoss ?? null,
      takeProfit: trade?.takeProfit ?? null,
      macroNote,
    })
  }

  const theses = await aiTheses(blocks)
  const cards = blocks
    .map((block) => {
      const thesis = theses.get(block.symbol) ?? templateThesis(block)
      return `
      <div style="border:1px solid #eee;border-radius:8px;padding:12px 14px;margin:12px 0;">
        <h4 style="margin:0 0 6px;">${block.symbol} — ${block.name} · ${usd(block.marketValue)} (${block.quantity} acc.)</h4>
        <p style="margin:0 0 8px;font-size:13px;color:#444;">
          Precio ${usd(block.marketPrice)} · costo medio ${usd(block.avgCost)}
          ${block.trendLabel ? ` · señal <strong>${block.trendLabel}</strong>` : ''}
        </p>
        <p style="margin:0 0 8px;font-size:13px;"><strong>Qué hace:</strong> ${business}</p>
        <p style="margin:0 0 8px;font-size:12px;color:#555;white-space:pre-line;"><strong>Fundamentales:</strong> ${fundamentals}</p>
        <p style="margin:0;font-size:14px;line-height:1.5;"><strong>Por qué la tiene el agente:</strong> ${thesis}</p>
      </div>`
    })
    .join('')

  return `
    <h3>Posiciones abiertas — guía del día</h3>
    <p style="color:#666;font-size:13px;">Paper · posiciones que el agente sigue con stop/objetivo. Texto generado con datos públicos + reglas del bot; no es recomendación de compra/venta.</p>
    ${cards}`
}