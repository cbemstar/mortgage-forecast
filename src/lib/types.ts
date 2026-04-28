export type PaymentFrequency = 'weekly' | 'fortnightly' | 'monthly'

export type LoanTranche = {
  id: string
  label: string
  /** Outstanding balance in dollars; negative means offset / credit balance */
  balance: number
  /** Nominal annual interest rate in percent (e.g. 5.9 for 5.9%) */
  annualRatePercent: number
  /** Scheduled payment in dollars at the chosen payment frequency */
  payment: number
  /** Lowest required payment shown by the lender; falls back to payment when unknown */
  minimumPayment?: number
  /** When the fixed rate ends (inclusive of that week). Omit for variable-only tranches */
  fixedUntil?: string | null
  /** Rate after fixed period ends; falls back to global floating rate if omitted */
  rateAfterFixedPercent?: number | null
}

export type SimulationParams = {
  scenarioName: string
  startDate: Date
  paymentFrequency: PaymentFrequency
  /** Applied on top of all tranche payments; same frequency as tranche payments */
  extraPayment: number
  /** Default annual rate used after fixed terms and when rateAfterFixed is not set */
  globalFloatingRatePercent: number
  tranches: LoanTranche[]
  maxYears: number
}

export type WeeklySnapshot = {
  date: Date
  balances: Record<string, number>
  totalDebt: number
  cumulativeInterest: number
}

export type SimulationResult = {
  debtFreeDate: Date | null
  /** Never debt-free within maxYears */
  hitHorizon: boolean
  totalInterestPaid: number
  totalPrincipalPaid: number
  weeksSimulated: number
  snapshots: WeeklySnapshot[]
  /** Human-readable warnings from the engine */
  warnings: string[]
}
