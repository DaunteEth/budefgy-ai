// Minimal types for strategy engine integration
export type Account = {
  id: string
  user_id: string
  class: string | null
  balance: number | null
  available: number | null
  currency: string | null
}

export type Debt = {
  account_id: string | null
  name: string | null
  balance: number
  apr: number
  min_payment_method: string
  min_payment_amount: number | null
  opened_date: string | null
  maturity_date: string | null
  payment_frequency: string | null
  term_months: number | null
}

export type Recurring = {
  id: string
  user_id: string
  type: 'income' | 'expense'
  amount: number
  cadence: string // monthly/biweekly/weekly/...
  next_due_at: string | null
  direction?: string | null // raw txn_type (e.g., 'payment')
  is_debt_payment?: boolean // derived: true if direction indicates debt servicing
}

export type FinancialState = {
  userId: string
  asOf: string
  accounts: Account[]
  debts: Debt[]
  recurring: Recurring[]
  // Optional monthly cashflow summary derived from recent transactions (Plaid + manual)
  txMonthly?: { income: number; expenses: number; net: number }
}

export type StrategyEvaluation = {
  strategy: string
  asOf: string
  monthlyMinimums: number
  debtsSorted: { account_id: string | null; balance: number; apr: number; min: number }[]
  notes?: string[]
}
