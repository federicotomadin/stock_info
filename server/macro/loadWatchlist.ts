import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { MacroWatchlist } from './types.js'

let cached: MacroWatchlist | null = null
let cachedPath = ''

export function loadMacroWatchlist(path = process.env.MACRO_WATCHLIST_PATH?.trim()): MacroWatchlist {
  const resolved = path || join(process.cwd(), 'config', 'macro-watchlist.json')
  if (cached && cachedPath === resolved) return cached

  const raw = readFileSync(resolved, 'utf8')
  const parsed = JSON.parse(raw) as MacroWatchlist
  if (!parsed.signals?.length) {
    throw new Error(`macro-watchlist vacío: ${resolved}`)
  }
  cached = parsed
  cachedPath = resolved
  return parsed
}