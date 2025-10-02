import { z } from "zod"

export const CreateRecurringSchema = z.object({
  name: z.string().min(1),
  type: z.enum(['income','expense','transfer']).default('expense'),
  // Accept legacy 'amount' and new 'amount_estimate' for DB alignment
  amount: z.number().optional(),
  amount_estimate: z.number().optional(),
  cadence: z.enum(['weekly','biweekly','semi_monthly','monthly','quarterly','annual']).default('monthly'),
  // Accept legacy 'next_due_at' and new 'next_due_date'
  next_due_at: z.string().datetime().nullable().optional(),
  next_due_date: z.string().datetime().nullable().optional(),
  account_id: z.string().nullable().optional(),
  category: z.string().nullable().optional(),
  metadata: z.any().optional(),
})

export const PatchRecurringSchema = z.object({
  name: z.string().min(1).optional(),
  type: z.enum(['income','expense','transfer']).optional(),
  // Accept both legacy and DB-aligned fields
  amount: z.number().optional(),
  amount_estimate: z.number().optional(),
  cadence: z.enum(['weekly','biweekly','semi_monthly','monthly','quarterly','annual']).optional(),
  next_due_at: z.string().datetime().nullable().optional(),
  next_due_date: z.string().datetime().nullable().optional(),
  account_id: z.string().nullable().optional(),
  category: z.string().nullable().optional(),
  metadata: z.any().optional(),
})