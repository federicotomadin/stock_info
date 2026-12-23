import { hasApiOriginConfigured } from '../services/servicesAPI.ts'

const DEFAULT_ATTEMPTS = 6
const DEFAULT_DELAY_MS = 15_000
/** Render free tier cold start can exceed 60s. */
const FETCH_TIMEOUT_MS = 120_000

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms)
  })
}

export function shouldRetryApiFetch(): boolean {
  return import.meta.env.PROD && hasApiOriginConfigured()
}

/**
 * Retries slow/cold Render API wake-ups in production. Local dev uses a single attempt.
 */
export async function fetchWithRetry(
  url: string,
  init?: RequestInit,
  options?: { attempts?: number; delayMs?: number }
): Promise<Response> {
  const retry = shouldRetryApiFetch()
  const attempts = retry ? (options?.attempts ?? DEFAULT_ATTEMPTS) : 1
  const delayMs = options?.delayMs ?? DEFAULT_DELAY_MS
  let lastError: unknown

  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const controller = new AbortController()
    const timeoutId = window.setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS)
    try {
      const response = await fetch(url, { ...init, signal: controller.signal })
      window.clearTimeout(timeoutId)
      if (response.ok || response.status < 502) {
        return response
      }
      lastError = new Error(`HTTP ${response.status}`)
    } catch (error) {
      window.clearTimeout(timeoutId)
      lastError = error
    }

    if (attempt < attempts - 1) {
      await sleep(delayMs)
    }
  }

  throw lastError instanceof Error ? lastError : new Error('fetch failed')
}

export function apiReachabilityErrorMessage(): string {
  if (import.meta.env.PROD && !hasApiOriginConfigured()) {
    return 'No API URL in this build. Set repository secret VITE_API_ORIGIN (https backend URL, no trailing slash) and redeploy GitHub Pages.'
  }
  if (hasApiOriginConfigured()) {
    return 'Could not reach the API after several attempts. Render free tier may be waking up — wait about a minute and refresh, or open /api/health on the API host in another tab.'
  }
  return 'Could not connect to local server. Run npm run dev (API on :9001).'
}