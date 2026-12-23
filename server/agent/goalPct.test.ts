import { describe, expect, it } from 'vitest'
import { weeklyPctFromAnnualProfit } from './goalPct.js'

describe('goalPct', () => {
  it('maps 25% annual to ~0.43% weekly compounded', () => {
    const weekly = weeklyPctFromAnnualProfit(25)
    expect(weekly).toBeGreaterThan(0.4)
    expect(weekly).toBeLessThan(0.5)
    const compounded = Math.pow(1 + weekly / 100, 52) - 1
    expect(compounded * 100).toBeGreaterThan(24.5)
    expect(compounded * 100).toBeLessThan(25.5)
  })
})