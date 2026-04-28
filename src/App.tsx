import {
  AlertTriangle,
  Building2,
  Calculator,
  CalendarClock,
  ChevronDown,
  Flag,
  LayoutGrid,
  LineChart,
  Settings2,
  Sparkles,
  TableProperties,
  Target,
  Trash2,
  TrendingDown,
  Wallet,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  DEFAULT_FLOATING_RATE,
  DEFAULT_LOAN_ACCOUNTS,
  DEFAULT_PAYMENT_FREQUENCY,
  DEFAULT_START_DATE,
  PORTAL_AS_OF_LABEL,
  PORTAL_BALANCE_AVAILABLE,
  PORTAL_DEBT_FREE_DAYS,
  PORTAL_DEBT_FREE_LABEL,
  PORTAL_DEBT_FREE_MONTHS,
  PORTAL_DEBT_FREE_YEARS,
  PORTAL_MONTHLY_PAYMENT,
  PORTAL_TOTAL_HOME_LOAN,
} from './data/defaultScenario'
import {
  debtFreeCountdown,
  downsampleSnapshots,
  formatCurrency,
  formatDuration,
  paymentPerWeek,
  simulateMortgage,
} from './lib/mortgage'
import type { LoanTranche, PaymentFrequency } from './lib/types'

const inputBase =
  'w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 shadow-sm transition placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/25 dark:border-slate-600 dark:bg-slate-800/80 dark:text-slate-100 dark:placeholder:text-slate-500'

const labelClass = 'mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400'
const MS_PER_DAY = 86_400_000

function cloneAccounts(t: LoanTranche[]): LoanTranche[] {
  return t.map((x) => ({ ...x }))
}

function parseStartDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d)
}

function addProjectionDuration(start: Date, years: number, months: number, days: number): Date {
  return new Date(
    start.getFullYear() + years,
    start.getMonth() + months,
    start.getDate() + days,
  )
}

function daysBetween(from: Date, to: Date): number {
  return Math.round((to.getTime() - from.getTime()) / MS_PER_DAY)
}

function findCalibrationPayment(params: {
  startDate: Date
  paymentFrequency: PaymentFrequency
  globalFloatingRatePercent: number
  tranches: LoanTranche[]
  maxYears: number
  targetDate: Date
}): number {
  const targetDays = daysBetween(params.startDate, params.targetDate)
  if (targetDays <= 0) return 0

  const run = (extraPayment: number) =>
    simulateMortgage({
      scenarioName: 'calibration',
      startDate: params.startDate,
      paymentFrequency: params.paymentFrequency,
      extraPayment,
      globalFloatingRatePercent: params.globalFloatingRatePercent,
      tranches: cloneAccounts(params.tranches),
      maxYears: params.maxYears,
    })

  const noCalibration = run(0)
  if (noCalibration.debtFreeDate && daysBetween(params.startDate, noCalibration.debtFreeDate) <= targetDays) {
    return 0
  }

  let low = 0
  let high = 10
  for (let i = 0; i < 24; i += 1) {
    const result = run(high)
    if (result.debtFreeDate && daysBetween(params.startDate, result.debtFreeDate) <= targetDays) break
    high *= 2
  }

  for (let i = 0; i < 28; i += 1) {
    const mid = (low + high) / 2
    const result = run(mid)
    if (result.debtFreeDate && daysBetween(params.startDate, result.debtFreeDate) <= targetDays) {
      high = mid
    } else {
      low = mid
    }
  }

  return Math.round(high * 100) / 100
}

export default function App() {
  const [startDateIso, setStartDateIso] = useState(DEFAULT_START_DATE)
  const [frequency, setFrequency] = useState<PaymentFrequency>(DEFAULT_PAYMENT_FREQUENCY)
  const [floatingRate, setFloatingRate] = useState(DEFAULT_FLOATING_RATE)
  const [extraPayment, setExtraPayment] = useState(0)
  const [maxYears, setMaxYears] = useState(40)
  const [targetYears, setTargetYears] = useState(PORTAL_DEBT_FREE_YEARS)
  const [targetMonths, setTargetMonths] = useState(PORTAL_DEBT_FREE_MONTHS)
  const [targetDays, setTargetDays] = useState(PORTAL_DEBT_FREE_DAYS)
  const [accounts, setAccounts] = useState<LoanTranche[]>(() => cloneAccounts(DEFAULT_LOAN_ACCOUNTS))

  const projectionStartDate = useMemo(() => parseStartDate(startDateIso), [startDateIso])
  const nzhlTargetDate = useMemo(
    () => addProjectionDuration(projectionStartDate, targetYears, targetMonths, targetDays),
    [projectionStartDate, targetYears, targetMonths, targetDays],
  )

  const calibrationTopUp = useMemo(
    () =>
      findCalibrationPayment({
        startDate: projectionStartDate,
        paymentFrequency: frequency,
        globalFloatingRatePercent: floatingRate,
        tranches: accounts,
        maxYears,
        targetDate: nzhlTargetDate,
      }),
    [accounts, floatingRate, frequency, maxYears, nzhlTargetDate, projectionStartDate],
  )

  const scheduledOnlyParams = useMemo(
    () => ({
      scenarioName: 'nzhl-matched',
      startDate: projectionStartDate,
      paymentFrequency: frequency,
      extraPayment: calibrationTopUp,
      globalFloatingRatePercent: floatingRate,
      tranches: cloneAccounts(accounts),
      maxYears,
    }),
    [accounts, calibrationTopUp, floatingRate, frequency, maxYears, projectionStartDate],
  )

  const withExtraParams = useMemo(
    () => ({
      scenarioName: 'extra',
      startDate: projectionStartDate,
      paymentFrequency: frequency,
      extraPayment: calibrationTopUp + extraPayment,
      globalFloatingRatePercent: floatingRate,
      tranches: cloneAccounts(accounts),
      maxYears,
    }),
    [accounts, calibrationTopUp, extraPayment, floatingRate, frequency, maxYears, projectionStartDate],
  )

  const scheduledOnly = useMemo(() => simulateMortgage(scheduledOnlyParams), [scheduledOnlyParams])
  const withExtra = useMemo(() => simulateMortgage(withExtraParams), [withExtraParams])

  const weeklyScheduled = useMemo(() => {
    return accounts.reduce((s, t) => s + paymentPerWeek(t.payment, frequency), 0)
  }, [accounts, frequency])

  const weeklyWithExtra = useMemo(
    () => weeklyScheduled + paymentPerWeek(extraPayment, frequency),
    [weeklyScheduled, frequency, extraPayment],
  )

  const netFromAccounts = useMemo(() => {
    return accounts.reduce((s, t) => s + t.balance, 0)
  }, [accounts])

  const chartRows = useMemo(() => {
    const sRows = downsampleSnapshots(withExtra.snapshots, 120)
    return sRows.map((row) => {
      const t = row.date.getTime()
      let lastS = 0
      for (const snap of scheduledOnly.snapshots) {
        if (snap.date.getTime() <= t) lastS = snap.totalDebt
      }
      return {
        date: t,
        scheduled: Math.max(0, lastS),
        withExtra: Math.max(0, row.totalDebt),
        ahead: Math.max(0, lastS - row.totalDebt),
      }
    })
  }, [scheduledOnly.snapshots, withExtra.snapshots])

  const interestDelta = withExtra.totalInterestPaid - scheduledOnly.totalInterestPaid
  const scheduledPayoffDays = scheduledOnly.debtFreeDate
    ? daysBetween(projectionStartDate, scheduledOnly.debtFreeDate)
    : null
  const extraPayoffDays = withExtra.debtFreeDate
    ? daysBetween(projectionStartDate, withExtra.debtFreeDate)
    : null
  const maxPayoffDays = Math.max(scheduledPayoffDays ?? 1, extraPayoffDays ?? 1, 1)
  const payoffDaysSaved =
    scheduledPayoffDays !== null && extraPayoffDays !== null
      ? scheduledPayoffDays - extraPayoffDays
      : null
  const highlightRows = useMemo(() => {
    return chartRows
      .filter((_, index) => index % 8 === 0)
      .slice(0, 18)
      .map((row) => ({
        ...row,
        label: new Date(row.date).toLocaleString(undefined, {
          month: 'short',
          year: '2-digit',
        }),
      }))
  }, [chartRows])

  function updateAccount(id: string, patch: Partial<LoanTranche>) {
    setAccounts((prev) => prev.map((a) => (a.id === id ? { ...a, ...patch } : a)))
  }

  function addAccount() {
    const id = `acct_${Math.random().toString(36).slice(2, 9)}`
    setAccounts((prev) => [
      ...prev,
      {
        id,
        label: 'Another account',
        balance: 0,
        annualRatePercent: floatingRate,
        payment: 0,
        fixedUntil: null,
        rateAfterFixedPercent: null,
      },
    ])
  }

  function removeAccount(id: string) {
    setAccounts((prev) => prev.filter((a) => a.id !== id))
  }

  function resetToPortalData() {
    setAccounts(cloneAccounts(DEFAULT_LOAN_ACCOUNTS))
    setStartDateIso(DEFAULT_START_DATE)
    setFrequency(DEFAULT_PAYMENT_FREQUENCY)
    setFloatingRate(DEFAULT_FLOATING_RATE)
    setExtraPayment(0)
    setMaxYears(40)
    setTargetYears(PORTAL_DEBT_FREE_YEARS)
    setTargetMonths(PORTAL_DEBT_FREE_MONTHS)
    setTargetDays(PORTAL_DEBT_FREE_DAYS)
  }

  const navLinks = [
    { href: '#dashboard', label: 'NZHL snapshot' },
    { href: '#how-it-works', label: 'How it works' },
    { href: '#extra', label: 'Extra payment' },
    { href: '#accounts', label: 'Loan accounts' },
    { href: '#results', label: 'Results' },
    { href: '#chart', label: 'Chart' },
  ]

  return (
    <div className="min-h-svh bg-gradient-to-b from-slate-100 via-white to-slate-50 text-slate-900 dark:from-slate-950 dark:via-slate-900 dark:to-slate-950 dark:text-slate-100">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-indigo-600 focus:px-4 focus:py-2 focus:text-white"
      >
        Skip to content
      </a>

      <header className="border-b border-slate-200/80 bg-white/90 shadow-sm backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/90">
        <div className="mx-auto flex max-w-5xl flex-col gap-4 px-4 py-5 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-md shadow-indigo-600/25">
                <Building2 className="h-5 w-5" aria-hidden />
              </span>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                  Planning tool
                </p>
                <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
                  Mortgage scenario lab
                </p>
              </div>
            </div>
          </div>
          <nav aria-label="On this page" className="flex flex-wrap gap-2">
            {navLinks.map(({ href, label }) => (
              <a
                key={href}
                href={href}
                className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 shadow-sm transition hover:border-indigo-300 hover:text-indigo-700 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-indigo-500 dark:hover:text-indigo-300"
              >
                {label}
              </a>
            ))}
          </nav>
        </div>
      </header>

      <main id="main" className="mx-auto max-w-5xl px-4 pb-20 pt-8 sm:px-6">
        <div className="mb-10">
          <h1 className="text-balance text-3xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-4xl">
            When could we be mortgage-free?
          </h1>
          <p className="mt-4 max-w-3xl text-pretty text-base leading-relaxed text-slate-600 dark:text-slate-300">
            This tool uses <strong className="font-semibold text-slate-800 dark:text-white">your loan splits and payment amounts</strong> from the screenshots you shared, then calibrates the model so the current projection matches NZHL’s{' '}
            <strong className="font-semibold text-slate-800 dark:text-white">10 years, 8 months, 19 days</strong>. From there, add $10, $50, or any other amount to see how much sooner that countdown becomes.
          </p>
        </div>

        <section
          id="dashboard"
          className="mb-8 scroll-mt-28 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm dark:border-slate-700 dark:bg-slate-900/50 dark:shadow-none"
          aria-label="Figures from your NZHL dashboard"
        >
          <div className="mb-6 flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
              <LayoutGrid className="h-5 w-5" aria-hidden />
            </span>
            <div>
              <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                From your NZHL dashboard
              </h2>
              <p className="text-sm text-slate-500 dark:text-slate-400">{PORTAL_AS_OF_LABEL}</p>
            </div>
          </div>

          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <li className="rounded-xl border border-slate-100 bg-slate-50/80 p-4 dark:border-slate-700 dark:bg-slate-800/50">
              <span className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                <Wallet className="h-3.5 w-3.5" aria-hidden />
                Total home loan
              </span>
              <span className="mt-2 block text-xl font-bold tabular-nums text-slate-900 dark:text-white">
                {formatCurrency(PORTAL_TOTAL_HOME_LOAN)}
              </span>
            </li>
            <li className="rounded-xl border border-slate-100 bg-slate-50/80 p-4 dark:border-slate-700 dark:bg-slate-800/50">
              <span className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                <TrendingDown className="h-3.5 w-3.5" aria-hidden />
                Balance available
              </span>
              <span className="mt-2 block text-xl font-bold tabular-nums text-slate-900 dark:text-white">
                {formatCurrency(PORTAL_BALANCE_AVAILABLE)}
              </span>
            </li>
            <li className="rounded-xl border border-slate-100 bg-slate-50/80 p-4 dark:border-slate-700 dark:bg-slate-800/50">
              <span className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                <CalendarClock className="h-3.5 w-3.5" aria-hidden />
                Monthly payment (summary)
              </span>
              <span className="mt-2 block text-xl font-bold tabular-nums text-slate-900 dark:text-white">
                {formatCurrency(PORTAL_MONTHLY_PAYMENT)}
              </span>
            </li>
            <li className="rounded-xl border border-indigo-100 bg-indigo-50/60 p-4 dark:border-indigo-900/50 dark:bg-indigo-950/40">
              <span className="flex items-center gap-2 text-xs font-medium text-indigo-700 dark:text-indigo-300">
                <Target className="h-3.5 w-3.5" aria-hidden />
                Debt-free (NZHL projection)
              </span>
              <span className="mt-2 block text-xl font-bold text-indigo-900 dark:text-indigo-100">
                {PORTAL_DEBT_FREE_LABEL}
              </span>
              <span className="mt-1 block text-xs font-medium text-indigo-700 dark:text-indigo-300">
                {targetYears}y {targetMonths}m {targetDays}d from start
              </span>
            </li>
          </ul>

          <p className="mt-6 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
            Below, each row is one <strong className="font-medium text-slate-800 dark:text-slate-200">loan account</strong> like on your Home loans screen. Negative “money owed” is{' '}
            <strong className="font-medium text-slate-800 dark:text-slate-200">credit</strong> on …000 (your figures show −$1,067). Sum of balances in the table:{' '}
            <strong className="tabular-nums text-slate-900 dark:text-white">{formatCurrency(netFromAccounts)}</strong>
            {Math.round(netFromAccounts) !== PORTAL_TOTAL_HOME_LOAN && (
              <span className="text-slate-500 dark:text-slate-500">
                {' '}
                — NZHL shows {formatCurrency(PORTAL_TOTAL_HOME_LOAN)} (rounding).
              </span>
            )}
          </p>
        </section>

        <section
          id="how-it-works"
          className="mb-8 scroll-mt-28 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm dark:border-slate-700 dark:bg-slate-900/50"
        >
          <div className="mb-5 flex items-center gap-3">
            <Sparkles className="h-5 w-5 text-amber-500" aria-hidden />
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">How to read the two projections</h2>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <div className="rounded-xl border border-slate-100 bg-gradient-to-br from-slate-50 to-white p-5 dark:border-slate-700 dark:from-slate-800/50 dark:to-slate-900/30">
              <h3 className="font-semibold text-slate-900 dark:text-white">NZHL-matched current projection</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                This is the starting point. The calculator adds a hidden calibration amount so this side lands on NZHL’s countdown.
              </p>
            </div>
            <div className="rounded-xl border border-indigo-100 bg-gradient-to-br from-indigo-50/80 to-white p-5 dark:border-indigo-900/40 dark:from-indigo-950/30 dark:to-slate-900/30">
              <h3 className="font-semibold text-indigo-950 dark:text-indigo-100">With extra repayments</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-indigo-100/80">
                Same calibrated starting point, plus the <strong className="text-indigo-950 dark:text-white">extra per week</strong> (or fortnight / month) you set below.
              </p>
            </div>
          </div>
        </section>

        <section
          id="extra"
          className="mb-8 scroll-mt-28 overflow-hidden rounded-2xl border-2 border-indigo-200 bg-gradient-to-br from-indigo-50 via-white to-white shadow-md shadow-indigo-500/10 dark:border-indigo-800 dark:from-indigo-950/40 dark:via-slate-900 dark:to-slate-900"
        >
          <div className="border-b border-indigo-100/80 bg-indigo-600/5 px-6 py-4 dark:border-indigo-900/50 dark:bg-indigo-950/20">
            <div className="flex flex-wrap items-center gap-3">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-lg shadow-indigo-600/30">
                <Calculator className="h-6 w-6" aria-hidden />
              </span>
              <div>
                <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Optional extra repayment</h2>
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  How much <strong className="font-medium text-slate-800 dark:text-slate-200">more</strong> than the NZHL-matched current projection would you pay each{' '}
                  {frequency === 'weekly' ? 'week' : frequency === 'fortnightly' ? 'fortnight' : 'month'}? Start at $0 to match NZHL.
                </p>
              </div>
            </div>
          </div>
          <div className="space-y-4 px-6 py-6">
            <label className="block">
              <span className={labelClass}>Extra payment ({frequency})</span>
              <div className="relative">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm font-medium text-slate-400">
                  $
                </span>
                <input
                  type="number"
                  step={10}
                  min={0}
                  value={extraPayment || ''}
                  placeholder="0"
                  onChange={(e) => setExtraPayment(Number(e.target.value) || 0)}
                  className={`${inputBase} pl-8 text-lg font-semibold tabular-nums`}
                  aria-describedby="weekly-equiv"
                />
              </div>
            </label>
            <div className="flex flex-wrap gap-2" aria-label="Quick extra repayment buttons">
              {[10, 25, 50, 100].map((amount) => (
                <button
                  key={amount}
                  type="button"
                  onClick={() => setExtraPayment(amount)}
                  className="rounded-full border border-indigo-200 bg-white px-3 py-1.5 text-xs font-semibold text-indigo-700 shadow-sm transition hover:bg-indigo-50 dark:border-indigo-800 dark:bg-slate-900 dark:text-indigo-300 dark:hover:bg-indigo-950/50"
                >
                  Try +${amount}
                </button>
              ))}
            </div>
            <p id="weekly-equiv" className="text-sm text-slate-600 dark:text-slate-400">
              Visible weekly equivalent (accounts + your extra):{' '}
              <strong className="tabular-nums text-slate-900 dark:text-white">{formatCurrency(weeklyWithExtra)}</strong>
              {extraPayment === 0 && (
                <span className="text-slate-500"> — same as your listed payments ({formatCurrency(weeklyScheduled)})</span>
              )}
            </p>
            <p className="rounded-xl bg-indigo-100/70 px-4 py-3 text-sm text-indigo-950 dark:bg-indigo-950/50 dark:text-indigo-100">
              Calibration: to make the simplified calculator match NZHL’s current projection, it applies an internal equivalent of{' '}
              <strong>{formatCurrency(calibrationTopUp)} per {frequency}</strong>. Your extra payment is added on top of that.
            </p>
          </div>
        </section>

        <details className="group mb-8 scroll-mt-28 rounded-2xl border border-slate-200/80 bg-white shadow-sm open:shadow-md dark:border-slate-700 dark:bg-slate-900/50">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-6 py-4 font-semibold text-slate-900 dark:text-white [&::-webkit-details-marker]:hidden">
            <span className="flex items-center gap-2">
              <Settings2 className="h-5 w-5 text-slate-500" aria-hidden />
              Advanced: dates, frequency &amp; rates
            </span>
            <ChevronDown className="h-5 w-5 shrink-0 text-slate-400 transition-transform duration-200 group-open:rotate-180" aria-hidden />
          </summary>
          <div className="border-t border-slate-100 px-6 pb-6 pt-2 dark:border-slate-700">
            <div className="grid gap-5 sm:grid-cols-2">
              <label className="block">
                <span className={labelClass}>Projection start date</span>
                <input
                  type="date"
                  value={startDateIso}
                  onChange={(e) => setStartDateIso(e.target.value)}
                  className={inputBase}
                />
              </label>
              <label className="block">
                <span className={labelClass}>How often you pay (whole table)</span>
                <select
                  value={frequency}
                  onChange={(e) => setFrequency(e.target.value as PaymentFrequency)}
                  className={inputBase}
                >
                  <option value="weekly">Weekly</option>
                  <option value="fortnightly">Fortnightly</option>
                  <option value="monthly">Monthly</option>
                </select>
              </label>
              <label className="block">
                <span className={labelClass}>Interest rate after fixed terms end (%)</span>
                <input
                  type="number"
                  step={0.05}
                  min={0}
                  value={floatingRate}
                  onChange={(e) => setFloatingRate(Number(e.target.value))}
                  className={inputBase}
                />
                <span className="mt-1.5 block text-xs text-slate-500 dark:text-slate-500">
                  Used when a fixed period has finished.
                </span>
              </label>
              <label className="block">
                <span className={labelClass}>Longest simulation (years)</span>
                <input
                  type="number"
                  step={1}
                  min={5}
                  max={50}
                  value={maxYears}
                  onChange={(e) => setMaxYears(Number(e.target.value) || 40)}
                  className={inputBase}
                />
              </label>
              <fieldset className="rounded-xl border border-slate-200 p-4 dark:border-slate-700 sm:col-span-2">
                <legend className="px-1 text-xs font-semibold text-slate-600 dark:text-slate-400">
                  NZHL current projection to match
                </legend>
                <div className="mt-3 grid grid-cols-3 gap-3">
                  <label className="block">
                    <span className={labelClass}>Years</span>
                    <input
                      type="number"
                      min={0}
                      value={targetYears}
                      onChange={(e) => setTargetYears(Number(e.target.value) || 0)}
                      className={inputBase}
                    />
                  </label>
                  <label className="block">
                    <span className={labelClass}>Months</span>
                    <input
                      type="number"
                      min={0}
                      max={11}
                      value={targetMonths}
                      onChange={(e) => setTargetMonths(Number(e.target.value) || 0)}
                      className={inputBase}
                    />
                  </label>
                  <label className="block">
                    <span className={labelClass}>Days</span>
                    <input
                      type="number"
                      min={0}
                      max={31}
                      value={targetDays}
                      onChange={(e) => setTargetDays(Number(e.target.value) || 0)}
                      className={inputBase}
                    />
                  </label>
                </div>
                <p className="mt-3 text-xs text-slate-500 dark:text-slate-500">
                  This makes “NZHL-matched current projection” land around{' '}
                  {nzhlTargetDate.toLocaleDateString(undefined, {
                    year: 'numeric',
                    month: 'short',
                    day: 'numeric',
                  })}
                  .
                </p>
              </fieldset>
            </div>
            <div className="mt-6 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={resetToPortalData}
                className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 shadow-sm transition hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                Reset to April 2026 NZHL numbers
              </button>
              <button
                type="button"
                onClick={addAccount}
                className="inline-flex items-center justify-center rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-medium text-white shadow-sm transition hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500"
              >
                Add another account row
              </button>
            </div>
          </div>
        </details>

        <section
          id="accounts"
          className="mb-8 scroll-mt-28 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm dark:border-slate-700 dark:bg-slate-900/50"
        >
          <div className="mb-5 flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-800">
                <TableProperties className="h-5 w-5 text-slate-700 dark:text-slate-300" aria-hidden />
              </span>
              <div>
                <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Your loan accounts</h2>
                <p className="mt-1 max-w-2xl text-sm text-slate-600 dark:text-slate-400">
                  From your screenshots. “Money owed” can be negative (credit / offset). “Fixed until” ends the fixed rate; leave blank if already floating. “After fixed” is the rate once fixed ends.
                </p>
              </div>
            </div>
          </div>

          <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[720px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-700">
                  <th className="pb-3 pr-3 font-semibold text-slate-700 dark:text-slate-300">Account</th>
                  <th className="pb-3 pr-3 font-semibold text-slate-700 dark:text-slate-300">Money owed</th>
                  <th className="pb-3 pr-3 font-semibold text-slate-700 dark:text-slate-300">Rate %</th>
                  <th className="pb-3 pr-3 font-semibold text-slate-700 dark:text-slate-300">Payment</th>
                  <th className="pb-3 pr-3 font-semibold text-slate-700 dark:text-slate-300">Fixed until</th>
                  <th className="pb-3 pr-3 font-semibold text-slate-700 dark:text-slate-300">After fixed %</th>
                  <th className="pb-3 font-semibold text-slate-700 dark:text-slate-300">
                    <span className="sr-only">Remove</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {accounts.map((t) => (
                  <tr key={t.id} className="align-middle">
                    <td className="py-3 pr-3">
                      <input
                        value={t.label}
                        onChange={(e) => updateAccount(t.id, { label: e.target.value })}
                        className={`${inputBase} min-w-[10rem]`}
                      />
                    </td>
                    <td className="py-3 pr-3">
                      <input
                        type="number"
                        value={t.balance}
                        onChange={(e) => updateAccount(t.id, { balance: Number(e.target.value) })}
                        className={`${inputBase} max-w-[8rem] tabular-nums`}
                      />
                    </td>
                    <td className="py-3 pr-3">
                      <input
                        type="number"
                        step={0.01}
                        value={t.annualRatePercent}
                        onChange={(e) =>
                          updateAccount(t.id, { annualRatePercent: Number(e.target.value) || 0 })
                        }
                        className={`${inputBase} max-w-[6rem] tabular-nums`}
                      />
                    </td>
                    <td className="py-3 pr-3">
                      <input
                        type="number"
                        value={t.payment || ''}
                        onChange={(e) => updateAccount(t.id, { payment: Number(e.target.value) || 0 })}
                        className={`${inputBase} max-w-[7rem] tabular-nums`}
                      />
                    </td>
                    <td className="py-3 pr-3">
                      <input
                        type="date"
                        value={t.fixedUntil ?? ''}
                        onChange={(e) =>
                          updateAccount(t.id, {
                            fixedUntil: e.target.value || null,
                          })
                        }
                        className={`${inputBase} max-w-[11rem]`}
                      />
                    </td>
                    <td className="py-3 pr-3">
                      <input
                        type="number"
                        step={0.05}
                        placeholder="—"
                        value={t.rateAfterFixedPercent ?? ''}
                        onChange={(e) =>
                          updateAccount(t.id, {
                            rateAfterFixedPercent: e.target.value === '' ? null : Number(e.target.value),
                          })
                        }
                        className={`${inputBase} max-w-[6rem]`}
                      />
                    </td>
                    <td className="py-3">
                      <button
                        type="button"
                        aria-label={`Remove ${t.label}`}
                        onClick={() => removeAccount(t.id)}
                        className="rounded-lg p-2 text-slate-400 transition hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/50"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="space-y-4 md:hidden">
            {accounts.map((t) => (
              <div
                key={`m-${t.id}`}
                className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 dark:border-slate-700 dark:bg-slate-800/40"
              >
                <div className="mb-3 flex items-start justify-between gap-2">
                  <label className="block flex-1">
                    <span className={labelClass}>Account</span>
                    <input
                      value={t.label}
                      onChange={(e) => updateAccount(t.id, { label: e.target.value })}
                      className={inputBase}
                    />
                  </label>
                  <button
                    type="button"
                    aria-label={`Remove ${t.label}`}
                    onClick={() => removeAccount(t.id)}
                    className="mt-6 rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/50"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <label className="block">
                    <span className={labelClass}>Money owed</span>
                    <input
                      type="number"
                      value={t.balance}
                      onChange={(e) => updateAccount(t.id, { balance: Number(e.target.value) })}
                      className={`${inputBase} tabular-nums`}
                    />
                  </label>
                  <label className="block">
                    <span className={labelClass}>Rate %</span>
                    <input
                      type="number"
                      step={0.01}
                      value={t.annualRatePercent}
                      onChange={(e) =>
                        updateAccount(t.id, { annualRatePercent: Number(e.target.value) || 0 })
                      }
                      className={`${inputBase} tabular-nums`}
                    />
                  </label>
                  <label className="block">
                    <span className={labelClass}>Payment</span>
                    <input
                      type="number"
                      value={t.payment || ''}
                      onChange={(e) => updateAccount(t.id, { payment: Number(e.target.value) || 0 })}
                      className={`${inputBase} tabular-nums`}
                    />
                  </label>
                  <label className="block">
                    <span className={labelClass}>After fixed %</span>
                    <input
                      type="number"
                      step={0.05}
                      placeholder="—"
                      value={t.rateAfterFixedPercent ?? ''}
                      onChange={(e) =>
                        updateAccount(t.id, {
                          rateAfterFixedPercent: e.target.value === '' ? null : Number(e.target.value),
                        })
                      }
                      className={inputBase}
                    />
                  </label>
                  <label className="col-span-2 block">
                    <span className={labelClass}>Fixed until</span>
                    <input
                      type="date"
                      value={t.fixedUntil ?? ''}
                      onChange={(e) =>
                        updateAccount(t.id, {
                          fixedUntil: e.target.value || null,
                        })
                      }
                      className={inputBase}
                    />
                  </label>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section id="results" className="mb-8 scroll-mt-28 grid gap-4 lg:grid-cols-2">
          <article className="flex flex-col rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm dark:border-slate-700 dark:bg-slate-900/50">
            <div className="mb-4 flex items-center gap-2">
              <Flag className="h-5 w-5 text-slate-500" aria-hidden />
              <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                NZHL-matched current projection
              </h3>
            </div>
            <p className="text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
              {scheduledOnly.debtFreeDate
                ? scheduledOnly.debtFreeDate.toLocaleDateString(undefined, {
                    weekday: 'short',
                    year: 'numeric',
                    month: 'short',
                    day: 'numeric',
                  })
                : 'Not within simulated period'}
            </p>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              {scheduledOnly.debtFreeDate
                ? debtFreeCountdown(projectionStartDate, scheduledOnly.debtFreeDate)
                : 'Try increasing the years in Advanced'}
            </p>
            <p className="mt-4 text-sm text-slate-600 dark:text-slate-400">
              Approximate interest until paid off:{' '}
              <span className="font-semibold tabular-nums text-slate-900 dark:text-white">
                {formatCurrency(scheduledOnly.totalInterestPaid)}
              </span>
            </p>
          </article>

          <article className="relative flex flex-col overflow-hidden rounded-2xl border-2 border-indigo-200 bg-gradient-to-br from-indigo-50 to-white p-6 shadow-md shadow-indigo-500/10 dark:border-indigo-800 dark:from-indigo-950/50 dark:to-slate-900">
            <div className="absolute right-4 top-4 h-16 w-16 rounded-full bg-indigo-500/10 blur-2xl" aria-hidden />
            <div className="relative mb-4 flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-indigo-600 dark:text-indigo-400" aria-hidden />
              <h3 className="text-sm font-semibold uppercase tracking-wide text-indigo-800 dark:text-indigo-300">
                With extra repayments
              </h3>
            </div>
            <p className="relative text-2xl font-bold tabular-nums text-indigo-950 dark:text-white">
              {withExtra.debtFreeDate
                ? withExtra.debtFreeDate.toLocaleDateString(undefined, {
                    weekday: 'short',
                    year: 'numeric',
                    month: 'short',
                    day: 'numeric',
                  })
                : 'Not within simulated period'}
            </p>
            <p className="relative mt-2 text-sm text-indigo-900/80 dark:text-indigo-200/80">
              {withExtra.debtFreeDate ? debtFreeCountdown(projectionStartDate, withExtra.debtFreeDate) : '—'}
            </p>
            <p className="relative mt-4 text-sm text-indigo-900/80 dark:text-indigo-200/80">
              Approximate interest until paid off:{' '}
              <span className="font-semibold tabular-nums text-indigo-950 dark:text-white">
                {formatCurrency(withExtra.totalInterestPaid)}
              </span>
            </p>
            {scheduledOnly.debtFreeDate && withExtra.debtFreeDate && (
              <p className="relative mt-3 text-sm text-indigo-800 dark:text-indigo-200/90">
                {withExtra.debtFreeDate.getTime() <= scheduledOnly.debtFreeDate.getTime()
                  ? `About ${formatDuration(withExtra.debtFreeDate, scheduledOnly.debtFreeDate)} sooner than NZHL’s current projection`
                  : `About ${formatDuration(scheduledOnly.debtFreeDate, withExtra.debtFreeDate)} later than NZHL’s current projection`}
              </p>
            )}
            <p
              className={`relative mt-4 inline-flex items-center rounded-lg px-3 py-2 text-sm font-semibold ${
                interestDelta <= 0
                  ? 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200'
                  : 'bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-200'
              }`}
            >
              {interestDelta <= 0 ? 'Less interest than NZHL-matched projection: ' : 'More interest than NZHL-matched projection: '}
              {formatCurrency(Math.abs(interestDelta))}
            </p>
          </article>
        </section>

        {(withExtra.warnings.length > 0 || scheduledOnly.warnings.length > 0) && (
          <section
            className="mb-8 rounded-2xl border border-amber-200 bg-amber-50/80 p-6 dark:border-amber-900/50 dark:bg-amber-950/30"
            aria-live="polite"
          >
            <div className="mb-3 flex items-center gap-2 text-amber-900 dark:text-amber-200">
              <AlertTriangle className="h-5 w-5 shrink-0" aria-hidden />
              <h2 className="font-semibold">Heads-up</h2>
            </div>
            <ul className="list-inside list-disc space-y-2 text-sm text-amber-950/90 dark:text-amber-100/90">
              {[...new Set([...scheduledOnly.warnings, ...withExtra.warnings])].map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          </section>
        )}

        <section
          id="chart"
          className="scroll-mt-28 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm dark:border-slate-700 dark:bg-slate-900/50"
        >
          <div className="mb-6 flex items-center gap-3">
            <LineChart className="h-5 w-5 text-slate-500" aria-hidden />
            <div>
              <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Payoff impact</h2>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                A clearer view of how much sooner and how far ahead the extra repayment puts you.
              </p>
            </div>
          </div>

          <div className="mb-6 rounded-2xl bg-slate-50 p-5 dark:bg-slate-800/40">
            <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Time to mortgage-free
                </h3>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Shorter bar means faster payoff.
                </p>
              </div>
              {payoffDaysSaved !== null && (
                <div className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200">
                  {payoffDaysSaved > 0
                    ? `${formatDuration(withExtra.debtFreeDate!, scheduledOnly.debtFreeDate!)} sooner`
                    : payoffDaysSaved === 0
                      ? 'Same payoff date'
                      : `${formatDuration(scheduledOnly.debtFreeDate!, withExtra.debtFreeDate!)} later`}
                </div>
              )}
            </div>

            <div className="space-y-5">
              <div>
                <div className="mb-2 flex items-center justify-between gap-3 text-xs font-medium text-slate-600 dark:text-slate-400">
                  <span>NZHL-matched current projection</span>
                  <span>
                    {scheduledOnly.debtFreeDate
                      ? debtFreeCountdown(projectionStartDate, scheduledOnly.debtFreeDate)
                      : 'Beyond horizon'}
                  </span>
                </div>
                <div className="h-4 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                  <div
                    className="h-full rounded-full bg-slate-500"
                    style={{
                      width: `${Math.max(5, ((scheduledPayoffDays ?? maxPayoffDays) / maxPayoffDays) * 100)}%`,
                    }}
                  />
                </div>
              </div>

              <div>
                <div className="mb-2 flex items-center justify-between gap-3 text-xs font-medium text-indigo-800 dark:text-indigo-200">
                  <span>With extra repayments</span>
                  <span>
                    {withExtra.debtFreeDate
                      ? debtFreeCountdown(projectionStartDate, withExtra.debtFreeDate)
                      : 'Beyond horizon'}
                  </span>
                </div>
                <div className="h-4 overflow-hidden rounded-full bg-indigo-100 dark:bg-indigo-950/70">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-emerald-400"
                    style={{
                      width: `${Math.max(5, ((extraPayoffDays ?? maxPayoffDays) / maxPayoffDays) * 100)}%`,
                    }}
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="mb-3 flex items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                How far ahead you are over time
              </h3>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Each bar is the approximate reduction in balance compared with NZHL’s matched projection.
              </p>
            </div>
          </div>

          <div className="h-[320px] w-full rounded-xl bg-slate-50/50 p-2 dark:bg-slate-800/30">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={highlightRows} margin={{ top: 8, right: 12, left: 4, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" className="stroke-slate-200 dark:stroke-slate-700" />
                <XAxis
                  dataKey="label"
                  minTickGap={24}
                  tick={{ fill: 'currentColor', fontSize: 11 }}
                  className="text-slate-500"
                />
                <YAxis
                  tickFormatter={(v) => `$${Math.round(v / 1000)}k`}
                  width={50}
                  tick={{ fill: 'currentColor', fontSize: 11 }}
                  className="text-slate-500"
                />
                <Tooltip
                  formatter={(value) => formatCurrency(Number(value ?? 0))}
                  labelFormatter={(_, rows) => {
                    const row = rows?.[0]?.payload as { date?: number } | undefined
                    return row?.date ? new Date(row.date).toLocaleDateString() : ''
                  }}
                  contentStyle={{
                    borderRadius: '12px',
                    border: '1px solid rgb(226 232 240)',
                    boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.08)',
                  }}
                />
                <Bar
                  name="Balance advantage"
                  dataKey="ahead"
                  radius={[8, 8, 0, 0]}
                  maxBarSize={34}
                >
                  {highlightRows.map((row) => (
                    <Cell
                      key={row.date}
                      fill={row.ahead > 0 ? '#6366f1' : '#cbd5e1'}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <footer className="mt-12 border-t border-slate-200 pt-8 text-sm leading-relaxed text-slate-500 dark:border-slate-800 dark:text-slate-500">
          <p>
            Simplified maths: weekly interest from annual rate ÷ 52; offset credit reduces interest on the other balances proportionally. Not identical to NZHL’s daily ledger or insurance, income, and behaviour assumptions behind “{PORTAL_DEBT_FREE_LABEL}”.
          </p>
        </footer>
      </main>
    </div>
  )
}
