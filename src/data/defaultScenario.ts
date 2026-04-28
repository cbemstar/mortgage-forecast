import type { LoanTranche, PaymentFrequency } from '../lib/types'

/** Figures from your NZHL dashboard (as at 24 April 2026 in the screenshots). */
export const PORTAL_AS_OF_LABEL = '24 April 2026'

export const PORTAL_TOTAL_HOME_LOAN = 551_229
export const PORTAL_BALANCE_AVAILABLE = 85_052
export const PORTAL_MONTHLY_PAYMENT = 4_233
/** Shown on your Overview / Projection pages — helpful reference; the calculator uses its own simplified maths. */
export const PORTAL_DEBT_FREE_LABEL = 'January 2037'
export const PORTAL_DEBT_FREE_YEARS = 10
export const PORTAL_DEBT_FREE_MONTHS = 8
export const PORTAL_DEBT_FREE_DAYS = 19

/** Start date for projections (matches “as at” on your loan summary). */
export const DEFAULT_START_DATE = '2026-04-24'

/** Rate used when a fixed period has ended — adjust if your bank quotes a different floating rate. */
export const DEFAULT_FLOATING_RATE = 5.9

/**
 * Each row matches one account on your “Home loans” screen.
 * Outstanding balances: fixed portions use your exact figures; …000 uses the credit (offset) balance shown.
 */
export const DEFAULT_LOAN_ACCOUNTS: LoanTranche[] = [
  {
    id: 't000',
    label: 'Floating …000',
    balance: -1_067,
    annualRatePercent: 6.0,
    payment: 8,
    minimumPayment: 8,
    fixedUntil: null,
    rateAfterFixedPercent: null,
  },
  {
    id: 't001',
    label: 'Floating …001',
    balance: 0,
    annualRatePercent: 5.9,
    payment: 42,
    minimumPayment: 42,
    fixedUntil: '2026-10-24',
    rateAfterFixedPercent: 5.9,
  },
  {
    id: 't002',
    label: 'Fixed …002',
    balance: 338_723,
    annualRatePercent: 4.79,
    payment: 430,
    minimumPayment: 418,
    fixedUntil: '2028-10-28',
    rateAfterFixedPercent: 5.9,
  },
  {
    id: 't003',
    label: 'Floating …003',
    balance: 0,
    annualRatePercent: 5.9,
    payment: 35,
    minimumPayment: 35,
    fixedUntil: '2027-10-28',
    rateAfterFixedPercent: 5.9,
  },
  {
    id: 't004',
    label: 'Floating …004',
    balance: 0,
    annualRatePercent: 5.9,
    payment: 35,
    minimumPayment: 35,
    fixedUntil: '2027-10-28',
    rateAfterFixedPercent: 5.9,
  },
  {
    id: 't005',
    label: 'Fixed …005',
    balance: 213_574,
    annualRatePercent: 4.49,
    payment: 426,
    minimumPayment: 260,
    fixedUntil: '2026-10-28',
    rateAfterFixedPercent: 5.9,
  },
]

export const DEFAULT_PAYMENT_FREQUENCY: PaymentFrequency = 'weekly'
