import { describe, it, expect } from 'vitest'

// Centralized schemas in lib/schemas
import { CreateAccountSchema } from '../../lib/schemas/accounts'
import { CreateAssetSchema } from '../../lib/schemas/assets'
import { CreateDebtSchema, PatchDebtSchema as DebtPatchSchema } from '../../lib/schemas/debts'
import { CreateRecurringSchema, PatchRecurringSchema as RecurringPatchSchema } from '../../lib/schemas/recurring'
import { CreateTransactionSchema, PatchTransactionSchema as TransactionPatchSchema } from '../../lib/schemas/transactions'

describe('API zod schemas (centralized in lib/schemas)', () => {
  it('CreateAccountSchema validates minimal manual account', () => {
    const res = CreateAccountSchema.safeParse({ name: 'Cash', class: 'cash', currency: 'USD', source: 'manual' })
    expect(res.success).toBe(true)
  })

  it('CreateAssetSchema requires name and value>=0', () => {
    expect(CreateAssetSchema.safeParse({ name: 'House', value: 0 }).success).toBe(true)
    expect(CreateAssetSchema.safeParse({ name: '', value: -5 }).success).toBe(false)
  })

  it('CreateDebtSchema validates base fields', () => {
    const ok = CreateDebtSchema.safeParse({ name: 'Visa', balance: 1200, apr: 19.99 })
    expect(ok.success).toBe(true)
  })

  it('DebtPatchSchema allows partial updates and guards ranges', () => {
    expect(DebtPatchSchema.safeParse({ apr: 9.5 }).success).toBe(true)
    expect(DebtPatchSchema.safeParse({ apr: -1 }).success).toBe(false)
  })

  it('CreateRecurringSchema validates cadence and type', () => {
    const ok = CreateRecurringSchema.safeParse({ type: 'expense', amount: 40, cadence: 'monthly', name: 'Netflix' })
    expect(ok.success).toBe(true)
    const bad = CreateRecurringSchema.safeParse({ type: 'foo', amount: 40, cadence: 'monthly', name: 'X' } as any)
    expect(bad.success).toBe(false)
  })

  it('RecurringPatchSchema accepts safe partials', () => {
    expect(RecurringPatchSchema.safeParse({ amount: 10 }).success).toBe(true)
    expect(RecurringPatchSchema.safeParse({ cadence: 'weekly' }).success).toBe(true)
  })

  it('CreateTransactionSchema validates base manual transaction', () => {
    const ok = CreateTransactionSchema.safeParse({ account_id: 'acc1', posted_at: new Date().toISOString(), amount: -12.34, source: 'manual' })
    expect(ok.success).toBe(true)
  })

  it('TransactionPatchSchema allows partials', () => {
    const res = TransactionPatchSchema.safeParse({ description: 'Edit', source: 'plaid' })
    expect(res.success).toBe(true)
  })
})
