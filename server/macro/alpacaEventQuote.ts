import { ALPACA_CONFIG } from '../broker/config.js'
import { fetchWithTimeout } from '../lib/http.js'

/** Reserva: cotización yes en $0–1 cuando Alpaca publique endpoint estable. */
export async function fetchEventYesProbability(symbol: string): Promise<number | null> {
  if (!symbol?.trim() || !ALPACA_CONFIG.apiKeyId || !ALPACA_CONFIG.apiSecretKey) return null

  const headers = {
    Accept: 'application/json',
    'APCA-API-KEY-ID': ALPACA_CONFIG.apiKeyId,
    'APCA-API-SECRET-KEY': ALPACA_CONFIG.apiSecretKey,
  }
  const candidates = [
    `${ALPACA_CONFIG.baseUrl}/v1beta1/prediction-markets/quotes/latest?symbols=${encodeURIComponent(symbol)}`,
    `https://data.alpaca.markets/v1beta1/prediction-markets/quotes/latest?symbols=${encodeURIComponent(symbol)}`,
  ]

  for (const url of candidates) {
    try {
      const response = await fetchWithTimeout(url, { headers }, 12000)
      if (!response.ok) continue
      const payload = (await response.json()) as Record<string, { ap?: number; bp?: number }>
      const row = payload?.[symbol] ?? payload?.quotes?.[symbol]
      const ask = row?.ap
      const bid = row?.bp
      const mid =
        Number.isFinite(ask) && Number.isFinite(bid)
          ? (Number(ask) + Number(bid)) / 2
          : Number.isFinite(ask)
            ? Number(ask)
            : Number.isFinite(bid)
              ? Number(bid)
              : null
      if (mid != null && mid >= 0 && mid <= 1) return mid
    } catch {
      /* try next */
    }
  }
  return null
}