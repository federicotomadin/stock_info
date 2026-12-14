import { describe, expect, it } from 'vitest'
import {
  computeThemeBoostsFromArticles,
  headlineMentionsTicker,
  parseNewsRssItems,
} from './themeWebRank.js'

describe('themeWebRank', () => {
  it('parses RSS titles', () => {
    const xml = `<?xml version="1.0"?><rss><channel>
      <item><title><![CDATA[Palo Alto Networks jumps on cyber alert]]></title><pubDate>Wed, 03 Dec 2026 21:00:00 GMT</pubDate></item>
    </channel></rss>`
    const items = parseNewsRssItems(xml)
    expect(items).toHaveLength(1)
    expect(items[0]!.title).toContain('Palo Alto Networks')
  })

  it('matches tickers and company names in headlines', () => {
    expect(headlineMentionsTicker('CrowdStrike (CRWD) rallies', 'CRWD')).toBe(true)
    expect(headlineMentionsTicker('Zscaler shares surge', 'ZS')).toBe(true)
    expect(headlineMentionsTicker('Apple beats earnings', 'ZS')).toBe(false)
  })

  it('boosts tickers with recent headline hits and sector tailwind', () => {
    const articles = [
      { title: 'Fortinet and Zscaler rise on post-quantum cybersecurity push', pubDate: new Date() },
      { title: 'CISA urges faster encryption upgrades for enterprises', pubDate: new Date() },
      { title: 'Palo Alto Networks sees demand after quantum-safe warning', pubDate: new Date() },
      { title: 'Cybersecurity stocks rally as CISA warns on encryption', pubDate: new Date() },
    ]
    const boosts = computeThemeBoostsFromArticles(articles, new Set(['ZS', 'PANW', 'FTNT', 'ABC']), {
      maxBoost: 9,
      sectorKeywordHitsForTailwind: 3,
    })
    expect((boosts.get('ZS')?.boost ?? 0) > 0).toBe(true)
    expect((boosts.get('PANW')?.boost ?? 0) > 0).toBe(true)
    expect(boosts.get('ABC')?.boost).toBeGreaterThan(0)
  })
})