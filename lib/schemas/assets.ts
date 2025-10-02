import { z } from 'zod'

export const CreateAssetSchema = z.object({
  name: z.string().min(1),
  account_id: z.string().nullable().optional(),
  value: z.number().nonnegative().default(0),
  type: z.string().nullable().optional(),
  source: z.enum(['plaid','manual','system']).default('manual'),
  metadata: z.any().optional(),
})
