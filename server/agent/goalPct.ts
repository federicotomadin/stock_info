const TRADING_WEEKS_PER_YEAR = 52

/** Meta semanal equivalente a un CAGR anual (compuesto 52 semanas). */
export function weeklyPctFromAnnualProfit(annualPct: number): number {
  if (!(annualPct > 0)) return 0
  const weekly = (Math.pow(1 + annualPct / 100, 1 / TRADING_WEEKS_PER_YEAR) - 1) * 100
  return Number(weekly.toFixed(4))
}

function parseOptionalPositive(raw: string | undefined): number | null {
  if (!raw?.trim()) return null
  const value = Number(raw)
  return Number.isFinite(value) && value > 0 ? value : null
}

export function resolveWeeklyProfitPctEnv(): number | null {
  const weekly = parseOptionalPositive(process.env.AGENT_WEEKLY_PROFIT_PCT)
  if (weekly != null) return weekly
  const annual = parseOptionalPositive(process.env.AGENT_ANNUAL_PROFIT_PCT)
  if (annual != null) return weeklyPctFromAnnualProfit(annual)
  return null
}

export function resolveWeeklyLossPctEnv(weeklyProfitPct: number | null): number | null {
  const loss = parseOptionalPositive(process.env.AGENT_WEEKLY_LOSS_PCT)
  if (loss != null) return loss
  if (weeklyProfitPct != null) {
    return Number((weeklyProfitPct / 2).toFixed(4))
  }
  const annualLoss = parseOptionalPositive(process.env.AGENT_ANNUAL_LOSS_PCT)
  if (annualLoss != null) return weeklyPctFromAnnualProfit(annualLoss)
  return null
}

export function resolveAnnualProfitPctEnv(): number | null {
  return parseOptionalPositive(process.env.AGENT_ANNUAL_PROFIT_PCT)
}