import { addDays, addWeeks, isBefore, startOfDay } from 'date-fns'
import type { LoanTranche, PaymentFrequency, SimulationParams, SimulationResult, WeeklySnapshot } from './types'

/** Convert a scheduled payment to an equivalent weekly amount */
export function paymentPerWeek(amount: number, frequency: PaymentFrequency): number {
  switch (frequency) {
    case 'weekly':
      return amount
    case 'fortnightly':
      return (amount * 26) / 52
    case 'monthly':
      return (amount * 12) / 52
    default: {
      const _exhaustive: never = frequency
      return _exhaustive
    }
  }
}

function parseIsoDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number)
  return startOfDay(new Date(y, m - 1, d))
}

function effectiveAnnualRate(
  tranche: LoanTranche,
  weekStart: Date,
  globalFloating: number,
): number {
  const fixedUntil = tranche.fixedUntil
  if (!fixedUntil) {
    return tranche.annualRatePercent
  }
  const endFixed = parseIsoDate(fixedUntil)
  if (isBefore(weekStart, endFixed) || weekStart.getTime() === endFixed.getTime()) {
    return tranche.annualRatePercent
  }
  return tranche.rateAfterFixedPercent ?? globalFloating
}

function distributeProRata(weights: number[], surplus: number): number[] {
  const total = weights.reduce((a, b) => a + b, 0)
  if (surplus <= 0 || total <= 0) return weights.map(() => 0)
  return weights.map((w) => (w / total) * surplus)
}

/** Net debt = sum of all account balances (credit / offset balances are negative). */
function netDebt(balances: Record<string, number>): number {
  return Object.values(balances).reduce((a, b) => a + b, 0)
}

export function simulateMortgage(raw: SimulationParams): SimulationResult {
  const warnings: string[] = []
  const startDate = startOfDay(raw.startDate)
  const maxWeeks = Math.ceil(raw.maxYears * 52)

  const balances: Record<string, number> = {}
  for (const t of raw.tranches) {
    balances[t.id] = t.balance
  }

  let cumulativeInterest = 0
  let weekIndex = 0
  let currentDate = startOfDay(startDate)

  const snapshots: WeeklySnapshot[] = []
  const initialNetDebt = netDebt(balances)

  const extraWeekly = paymentPerWeek(raw.extraPayment, raw.paymentFrequency)

  const recordSnapshot = () => {
    const totalDebt = netDebt(balances)
    snapshots.push({
      date: new Date(currentDate),
      balances: { ...balances },
      totalDebt,
      cumulativeInterest,
    })
  }

  recordSnapshot()

  while (weekIndex < maxWeeks) {
    const totalDebtBefore = netDebt(balances)
    if (totalDebtBefore <= 0.01) break

    let surplus = extraWeekly

    const grossIntr: Record<string, number> = {}
    let grossPos = 0
    for (const t of raw.tranches) {
      const b = balances[t.id] ?? 0
      if (b > 0) {
        const rate = effectiveAnnualRate(t, currentDate, raw.globalFloatingRatePercent)
        const gi = (b * (rate / 100)) / 52
        grossIntr[t.id] = gi
        grossPos += gi
      }
    }

    let offsetCredit = 0
    for (const t of raw.tranches) {
      const b = balances[t.id] ?? 0
      if (b < 0) {
        const rate = effectiveAnnualRate(t, currentDate, raw.globalFloatingRatePercent)
        offsetCredit += (-b * (rate / 100)) / 52
      }
    }

    const scale =
      grossPos > 1e-12
        ? Math.max(0, Math.min(1, (grossPos - offsetCredit) / grossPos))
        : 0

    for (const t of raw.tranches) {
      const payWeek = paymentPerWeek(t.payment, raw.paymentFrequency)
      const b = balances[t.id] ?? 0

      if (b > 0) {
        const grossI = grossIntr[t.id] ?? 0
        const effectiveIntr = grossI * scale
        cumulativeInterest += effectiveIntr
        const newB = b + effectiveIntr - payWeek
        if (newB <= 0) {
          surplus += -newB
          balances[t.id] = 0
        } else {
          balances[t.id] = newB
        }
        if (payWeek < effectiveIntr - 1e-6) {
          warnings.push(
            `Week ${weekIndex + 1}: "${t.label}" payment does not cover interest this week (under this model).`,
          )
        }
      } else {
        surplus += payWeek
      }
    }

    const positiveIds = raw.tranches
      .filter((t) => (balances[t.id] ?? 0) > 0)
      .map((t) => t.id)
    const weights = positiveIds.map((id) => balances[id] ?? 0)
    const allocation = distributeProRata(weights, surplus)

    positiveIds.forEach((id, i) => {
      const b = balances[id] ?? 0
      const pay = allocation[i] ?? 0
      balances[id] = Math.max(0, b - pay)
    })

    weekIndex += 1
    currentDate = addWeeks(currentDate, 1)

    if (weekIndex % 4 === 0 || weekIndex === 1) recordSnapshot()

    const totalDebtAfter = netDebt(balances)
    if (totalDebtAfter > totalDebtBefore + 1) {
      warnings.push('Total owing increased this week — check payments vs interest.')
    }
  }

  const finalDebt = netDebt(balances)
  const hitHorizon = weekIndex >= maxWeeks && finalDebt > 0.01

  if (hitHorizon) {
    warnings.push(
      `Loan not fully repaid within ${raw.maxYears} years — try more extra payment or a longer horizon (advanced).`,
    )
  }

  recordSnapshot()

  const debtFreeDate: Date | null =
    !hitHorizon && finalDebt <= 0.01 && weekIndex > 0 ? addDays(currentDate, -7) : null

  const totalPrincipalPaid = Math.max(0, initialNetDebt - Math.max(0, finalDebt))

  return {
    debtFreeDate,
    hitHorizon,
    totalInterestPaid: cumulativeInterest,
    totalPrincipalPaid,
    weeksSimulated: weekIndex,
    snapshots,
    warnings: [...new Set(warnings)].slice(0, 15),
  }
}

export function formatCurrency(n: number): string {
  return n.toLocaleString(undefined, {
    style: 'currency',
    currency: 'NZD',
    maximumFractionDigits: 0,
  })
}

export function formatDuration(from: Date, to: Date): string {
  let months =
    (to.getFullYear() - from.getFullYear()) * 12 + (to.getMonth() - from.getMonth())
  let days = to.getDate() - from.getDate()
  if (days < 0) {
    months -= 1
    const prev = new Date(to.getFullYear(), to.getMonth(), 0)
    days += prev.getDate()
  }
  const years = Math.floor(months / 12)
  const remMonths = months % 12
  const parts: string[] = []
  if (years > 0) parts.push(`${years} year${years === 1 ? '' : 's'}`)
  if (remMonths > 0) parts.push(`${remMonths} month${remMonths === 1 ? '' : 's'}`)
  if (days > 0) parts.push(`${days} day${days === 1 ? '' : 's'}`)
  return parts.join(' ') || '0 days'
}

export function debtFreeCountdown(from: Date, target: Date | null): string {
  if (!target) return 'Beyond projection horizon'
  if (isBefore(target, from)) return 'Already debt-free (under this model)'
  return formatDuration(from, target)
}

export function downsampleSnapshots<T extends { date: Date }>(
  rows: T[],
  maxPoints: number,
): T[] {
  if (rows.length <= maxPoints) return rows
  const step = Math.ceil(rows.length / maxPoints)
  const out: T[] = []
  for (let i = 0; i < rows.length; i += step) out.push(rows[i]!)
  const last = rows[rows.length - 1]
  if (last && out[out.length - 1] !== last) out.push(last)
  return out
}
