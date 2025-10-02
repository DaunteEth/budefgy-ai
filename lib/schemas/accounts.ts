import { z } from 'zod'

export const AllowedAccountClass = z.enum(['depository','investment','credit','loan','debt','cash','other'])

export const CreateAccountSchema = z.object({
  name: z.string().min(1),
  class: AllowedAccountClass,
  currency: z.string().min(1).default('USD'),
  balance: z.number().nullable().optional(),
  available: z.number().nullable().optional(),
  institution: z.string().nullable().optional(),
  source: z.enum(['plaid','manual','system']).default('manual'),
  external_id: z.string().nullable().optional(),
  is_closed: z.boolean().optional(),
  metadata: z.any().optional(),
})
