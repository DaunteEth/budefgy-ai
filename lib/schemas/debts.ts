import { z } from "zod"


export const CreateDebtSchema = z.object({
  name: z.string().min(1),
  balance: z.number().nonnegative().default(0),
  apr: z.number().min(0).default(0),
  min_payment_method: z.string().default('AMORTIZED_SCHEDULE'),
  min_payment_amount: z.number().min(0).nullable().optional(),
  term_months: z.number().int().min(0).nullable().optional(),
  payment_frequency: z.string().optional(),
  opened_date: z.string().nullable().optional(),
  maturity_date: z.string().nullable().optional(),
  account_id: z.string().nullable().optional(),
  metadata: z.any().optional(),
})

export const PatchDebtSchema = z.object({
  name: z.string().min(1).optional(),
  balance: z.number().min(0).optional(),
  apr: z.number().min(0).optional(),
  min_payment_method: z.string().optional(),
  min_payment_amount: z.number().min(0).nullable().optional(),
  term_months: z.number().int().min(0).nullable().optional(),
  payment_frequency: z.string().optional(),
  opened_date: z.string().nullable().optional(),
  maturity_date: z.string().nullable().optional(),
})
