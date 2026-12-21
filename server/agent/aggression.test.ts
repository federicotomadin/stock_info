import { describe, expect, it, beforeEach, afterEach } from 'vitest'
import { resolveAgentAggressionTuning } from './aggression.js'

describe('aggression presets', () => {
  const env = { ...process.env }

  beforeEach(() => {
    delete process.env.AGENT_AGGRESSIVENESS
    delete process.env.AGENT_MAX_RSI_FOR_ENTRY
    delete process.env.AGENT_MAX_MOMENTUM_MONTH_PCT
    delete process.env.AGENT_MR_MARKET_DISCIPLINE
    delete process.env.AGENT_MAX_NEW_TRADES_PER_RUN
  })

  afterEach(() => {
    process.env = { ...env }
  })

  it('aggressive loosens RSI and allows two buys per cycle', () => {
    process.env.AGENT_AGGRESSIVENESS = 'aggressive'
    const t = resolveAgentAggressionTuning()
    expect(t.level).toBe('aggressive')
    expect(t.maxRsiForEntry).toBe(80)
    expect(t.maxMomentumMonthChange).toBe(55)
    expect(t.mrMarketDiscipline).toBe(false)
    expect(t.maxNewTradesPerRun).toBe(2)
  })

  it('env override beats preset', () => {
    process.env.AGENT_AGGRESSIVENESS = 'aggressive'
    process.env.AGENT_MAX_RSI_FOR_ENTRY = '72'
    expect(resolveAgentAggressionTuning().maxRsiForEntry).toBe(72)
  })
})