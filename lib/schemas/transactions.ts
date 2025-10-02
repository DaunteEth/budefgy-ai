import { z } from "zod"


export const CreateTransactionSchema = z.object({
  account_id: z.string().min(1),
  posted_at: z.string().datetime().or(z.string().min(1)),
  amount: z.number(),
  description: z.string().nullable().optional(),
  merchant: z.string().nullable().optional(),
  category: z.string().nullable().optional(),
  pending: z.boolean().optional(),
  source: z.enum(['plaid','manual','system']).default('manual'),
  metadata: z.any().optional(),
})

export const PatchTransactionSchema = z.object({
  posted_at: z.string().datetime().or(z.string().min(1)).optional(),
  amount: z.number().optional(),
  description: z.string().nullable().optional(),
  merchant: z.string().nullable().optional(),
  category: z.string().nullable().optional(),
  pending: z.boolean().optional(),
  source: z.enum(['plaid','manual','system']).optional(),
  metadata: z.any().optional(),
})
