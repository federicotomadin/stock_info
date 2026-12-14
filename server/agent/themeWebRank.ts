import { fetchWithTimeout } from '../lib/http.js'
import { parseAgentSymbolList } from './buffettGuard.js'
import { AGENT_CONFIG } from './config.js'
import { toTickerSymbol } from '../broker/symbols.js'

const GOOGLE_NEWS_RSS = (q: string) =>
  `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=en-US&gl=US&ceid=US:en`

const TICKER_HEADLINE_ALIASES: Record<string, string[]> = {
  PANW: ['palo alto networks', 'palo alto'],
  CRWD: ['crowdstrike'],
  NET: ['cloudflare'],
  FTNT: ['fortinet'],
  ZS: ['zscaler'],
  CHKP: ['check point'],
  COIN: ['coinbase'],
  IBM: ['international business machines'],
}

export interface ThemeArticle {
  title: string
  pubDate: Date | null
}

export interface ThemeTickerBoost {
  boost: number
  hits: number
  reason: string
}

export interface ThemeWebRankSnapshot {
  at: string
  queries: string[]
  articles: number
  boosts: Array<{ symbol: string; boost: number; hits: number; reason: string }>
  error?: string
}

function decodeXmlText(raw: string): string {
  return raw
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim()
}

export function parseNewsRssItems(xml: string): ThemeArticle[] {
  const items: ThemeArticle[] = []
  const blocks = xml.matchAll(/<item>([\s\S]*?)<\/item>/gi)
  for (const block of blocks) {
    const chunk = block[1] ?? ''
    const titleM = chunk.match(/<title>([\s\S]*?)<\/title>/i)
    const dateM = chunk.match(/<pubDate>([\s\S]*?)<\/pubDate>/i)
    if (!titleM) continue
    let pubDate: Date | null = null
    if (dateM) {
      const parsed = new Date(dateM[1]!.trim())
      pubDate = Number.isNaN(parsed.getTime()) ? null : parsed
    }
    items.push({ title: decodeXmlText(titleM[1]!), pubDate })
  }
  return items
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

export function headlineMentionsTicker(title: string, symbol: string): boolean {
  const sym = symbol.toUpperCase()
  const text = title.toLowerCase()
  if (new RegExp(`\\$${escapeRegExp(sym)}\\b`, 'i').test(title)) return true
  if (new RegExp(`\\b${escapeRegExp(sym)}\\b`, 'i').test(title)) return true
  for (const alias of TICKER_HEADLINE_ALIASES[sym] ?? []) {
    if (text.includes(alias.toLowerCase())) return true
  }
  return false
}

/** Rank boost from recent web headlines for configured watchlist tickers. */
export function computeThemeBoostsFromArticles(
  articles: ThemeArticle[],
  watchTickers: Set<string>,
  opts: { maxBoost: number; sectorKeywordHitsForTailwind: number }
): Map<string, ThemeTickerBoost> {
  const out = new Map<string, ThemeTickerBoost>()
  const hits = new Map<string, number>()
  let sectorKeywordArticles = 0
  const sectorRe =
    /\b(cybersecurity|cyber security|post-quantum|post quantum|quantum-safe|quantum safe|cisa|encryption)\b/i

  for (const article of articles) {
    if (sectorRe.test(article.title)) sectorKeywordArticles += 1
    for (const raw of watchTickers) {
      const symbol = toTickerSymbol(raw)
      if (!headlineMentionsTicker(article.title, symbol)) continue
      hits.set(symbol, (hits.get(symbol) ?? 0) + 1)
    }
  }

  const perHit = Math.max(2, Math.round(opts.maxBoost / 3))
  for (const [symbol, count] of hits) {
    const boost = Math.min(opts.maxBoost, count * perHit)
    out.set(symbol, {
      boost,
      hits: count,
      reason: `${count} titular(es) reciente(s) en la web`,
    })
  }

  if (
    sectorKeywordArticles >= opts.sectorKeywordHitsForTailwind &&
    out.size < watchTickers.size
  ) {
    const tailwind = Math.max(2, Math.round(opts.maxBoost * 0.45))
    for (const raw of watchTickers) {
      const symbol = toTickerSymbol(raw)
      if (out.has(symbol)) continue
      out.set(symbol, {
        boost: tailwind,
        hits: 0,
        reason: `viento de sector (${sectorKeywordArticles} notas temáticas, sin mención directa)`,
      })
    }
  }

  return out
}

async function fetchGoogleNewsArticles(query: string, hours: number): Promise<ThemeArticle[]> {
  const cutoff = Date.now() - hours * 3600 * 1000
  const response = await fetchWithTimeout(
    GOOGLE_NEWS_RSS(query),
    { headers: { Accept: 'application/rss+xml, application/xml, text/xml, */*' } },
    25_000
  )
  if (!response.ok) {
    throw new Error(`Google News RSS HTTP ${response.status} (${query})`)
  }
  const xml = await response.text()
  return parseNewsRssItems(xml).filter((it) => !it.pubDate || it.pubDate.getTime() >= cutoff)
}

let cache: {
  expiresAt: number
  boosts: Map<string, ThemeTickerBoost>
  snapshot: ThemeWebRankSnapshot
} | null = null

function parseThemeQueries(raw: string | undefined): string[] {
  if (!raw?.trim()) {
    return ['post-quantum cybersecurity stocks', 'cybersecurity stocks rally']
  }
  return raw
    .split(/[|\n]+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 6)
}

export function resetThemeWebRankCacheForTests(): void {
  cache = null
}

export async function getThemeWebRankBoosts(): Promise<Map<string, ThemeTickerBoost>> {
  if (!AGENT_CONFIG.webThemeRank || !AGENT_CONFIG.webThemeTickers.size) {
    return new Map()
  }

  const now = Date.now()
  if (cache && cache.expiresAt > now) {
    return cache.boosts
  }

  const queries = parseThemeQueries(AGENT_CONFIG.webThemeQueries)
  const merged: ThemeArticle[] = []
  let fetchError: string | undefined

  for (const query of queries) {
    try {
      const batch = await fetchGoogleNewsArticles(query, AGENT_CONFIG.webThemeHours)
      merged.push(...batch)
    } catch (error) {
      fetchError = error instanceof Error ? error.message : 'fetch failed'
      break
    }
  }

  const boosts = computeThemeBoostsFromArticles(merged, AGENT_CONFIG.webThemeTickers, {
    maxBoost: AGENT_CONFIG.webThemeBoost,
    sectorKeywordHitsForTailwind: 4,
  })

  const snapshot: ThemeWebRankSnapshot = {
    at: new Date().toISOString(),
    queries,
    articles: merged.length,
    boosts: [...boosts.entries()].map(([symbol, row]) => ({
      symbol,
      boost: row.boost,
      hits: row.hits,
      reason: row.reason,
    })),
    ...(fetchError ? { error: fetchError } : {}),
  }

  cache = {
    expiresAt: now + AGENT_CONFIG.webThemeCacheMs,
    boosts,
    snapshot,
  }

  return boosts
}

export function getThemeWebRankSnapshot(): ThemeWebRankSnapshot | null {
  return cache?.snapshot ?? null
}

export function themeBoostForSymbol(
  boosts: Map<string, ThemeTickerBoost>,
  symbol: string
): number {
  return boosts.get(toTickerSymbol(symbol))?.boost ?? 0
}

export function parseWebThemeTickers(raw: string | undefined): Set<string> {
  return parseAgentSymbolList(raw)
}