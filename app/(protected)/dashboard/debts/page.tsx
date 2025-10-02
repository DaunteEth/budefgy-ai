'use client'

import { useMemo, useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'

import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui'
import {
  DashboardHeader,
  DashboardSection,
  DashboardShell,
  EmptyState,
} from '@/components/layout/dashboard-shell'
import {
  useCreateDebt,
  useDebts,
  useDeleteDebt,
  useMinimumPreview,
  useUpdateDebt,
  type Debt,
} from '@/lib/hooks/debts'
import type { MinimumResult } from '@/lib/finance/minimums'

const MethodEnum = z.enum([
  'AMORTIZED_SCHEDULE',
  'FIXED',
  'PERCENT_OF_BALANCE',
  'INTEREST_ONLY',
  'INTEREST_PLUS_PERCENT',
])

const FormSchema = z.object({
  name: z.string().min(1, 'Name is required'),
  balance: z.coerce.number().nonnegative('Balance must be >= 0'),
  apr: z.coerce.number().min(0, 'APR must be >= 0'),
  min_payment_method: MethodEnum.default('AMORTIZED_SCHEDULE'),
  min_payment_amount: z
    .union([z.coerce.number().min(0), z.literal('')])
    .optional()
    .transform((value) => (value === '' ? null : (value as number))),
  term_months: z
    .union([z.coerce.number().int().min(0), z.literal('')])
    .optional()
    .transform((value) => (value === '' ? null : (value as number))),
  payment_frequency: z.string().default('monthly'),
  opened_date: z.union([z.string(), z.literal('')]).optional().transform((value) => (value === '' ? null : (value as string))),
  maturity_date: z.union([z.string(), z.literal('')]).optional().transform((value) => (value === '' ? null : (value as string))),
})

type FormValues = z.infer<typeof FormSchema>

const currency = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
})

export default function DebtsPage() {
  const createDebt = useCreateDebt()
  const preview = useMinimumPreview()

  const defaultValues: FormValues = useMemo(
    () => ({
      name: '',
      balance: 0,
      apr: 0,
      min_payment_method: 'AMORTIZED_SCHEDULE',
      min_payment_amount: null,
      term_months: null,
      payment_frequency: 'monthly',
      opened_date: null,
      maturity_date: null,
    }),
    []
  )

  const form = useForm<FormValues>({
    defaultValues,
    resolver: zodResolver(FormSchema),
    mode: 'onChange',
  })

  form.register('min_payment_method')
  form.register('payment_frequency')

  const [suggestion, setSuggestion] = useState<MinimumResult | null>(null)
  useEffect(() => {
    const v = form.getValues()
    const ready = Number(v.balance) > 0 && Number(v.apr) >= 0
    const timer = setTimeout(async () => {
      if (!ready) { setSuggestion(null); return }
      try {
        const result = await preview.mutateAsync({
          balance: Number(v.balance),
          apr: Number(v.apr) / 100,
          min_payment_method: v.min_payment_method,
          min_payment_amount: v.min_payment_amount ?? null,
          term_months: v.term_months ?? null,
          payment_frequency: v.payment_frequency ?? 'monthly',
          opened_date: (v.opened_date as any) ?? null,
          maturity_date: (v.maturity_date as any) ?? null,
        } as any)
        setSuggestion(result)
      } catch { /* ignore preview errors for debounce */ }
    }, 500)
    return () => clearTimeout(timer)
  }, [
    form.watch('balance'),
    form.watch('apr'),
    form.watch('min_payment_method'),
    form.watch('min_payment_amount'),
    form.watch('term_months'),
    form.watch('payment_frequency'),
    form.watch('opened_date'),
    form.watch('maturity_date'),
  ])

  const { data: debts, isLoading, error, refetch } = useDebts()

  async function onSubmit(values: FormValues) {
    const payload = {
      ...values,
      apr: Number(values.apr ?? 0) / 100, // store as fraction
      min_payment_amount: values.min_payment_amount ?? null,
      term_months: values.term_months ?? null,
      opened_date: (values.opened_date as any) ?? null,
      maturity_date: (values.maturity_date as any) ?? null,
    }
    await createDebt.mutateAsync(payload)
    form.reset(defaultValues)
    refetch()
  }

  async function onPreview() {
    const values = form.getValues()
    const payload = {
      balance: Number(values.balance),
      apr: Number(values.apr) / 100, // transform percent to fraction for engine preview
      min_payment_method: values.min_payment_method,
      min_payment_amount: values.min_payment_amount ?? null,
      term_months: values.term_months ?? null,
      payment_frequency: values.payment_frequency ?? 'monthly',
      opened_date: (values.opened_date as any) ?? null,
      maturity_date: (values.maturity_date as any) ?? null,
    }
    const result: MinimumResult = await preview.mutateAsync(payload as any)
    alert(
      `Monthly minimum ${currency.format(result.amount)} (interest ${currency.format(result.breakdown.interest)}, principal ${currency.format(result.breakdown.principal)})`
    )
  }

  const totalBalance = (debts || []).reduce((sum, debt) => sum + Number(debt.balance ?? 0), 0)

  return (
    <DashboardShell>
      <DashboardHeader
        title="Debts"
        description="Model obligations to power payoff strategies and cash-flow guardrails."
        actions={
          <Button
            type="button"
            variant="outline"
            onClick={onPreview}
            disabled={!form.formState.isValid || preview.isPending}
          >
            Preview minimum
          </Button>
        }
      />

      <DashboardSection
        title="Outstanding balance"
        description="Current balances help Budgefy optimize repayments and surface risk warnings."
      >
        <Card className="border-none bg-background">
          <CardHeader>
            <CardTitle>Total balance</CardTitle>
            <CardDescription>Includes all manually tracked and synced debts.</CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-semibold tracking-tight">
              {currency.format(totalBalance)}
            </p>
            <p className="mt-2 text-sm text-muted-foreground">
              Add APR and term data to unlock amortization insights, minimum payment projections, and payoff sequencing intelligence.
            </p>
          </CardContent>
        </Card>
      </DashboardSection>

      <DashboardSection
        title="Create debt"
        description="Enter as much context as possible—minimum payoff logic adapts to method, frequency, and amortization horizon."
      >
        <form
          className="grid gap-4 md:grid-cols-2 lg:grid-cols-3"
          onSubmit={form.handleSubmit(onSubmit)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && (event.target as HTMLElement).tagName !== 'TEXTAREA') {
              event.preventDefault()
            }
          }}
        >
          <InputBlock
            label="Name"
            error={form.formState.errors.name?.message}
          >
            <Input placeholder="e.g. Sapphire Reserve" {...form.register('name')} />
          </InputBlock>
          <InputBlock
            label="Balance"
            error={form.formState.errors.balance?.message}
          >
            <Input type="number" step="0.01" {...form.register('balance', { valueAsNumber: true })} />
          </InputBlock>
          <InputBlock label="APR (%)" error={form.formState.errors.apr?.message}>
            <Input type="number" step="0.01" {...form.register('apr', { valueAsNumber: true })} />
            <p className="text-xs text-muted-foreground">Enter as percent, e.g., 24.99</p>
          </InputBlock>
          <InputBlock label="Minimum method" error={form.formState.errors.min_payment_method?.message}>
            <Select
              value={form.watch('min_payment_method')}
              onValueChange={(value) =>
                form.setValue('min_payment_method', value as FormValues['min_payment_method'], {
                  shouldDirty: true,
                })
              }
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {MethodEnum.options.map((method) => (
                  <SelectItem key={method} value={method}>
                    {method.replace(/_/g, ' ').toLowerCase()}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </InputBlock>
          <InputBlock label="Min amount / %">
            <Input type="number" step="0.01" {...form.register('min_payment_amount')} />
            {suggestion ? (
              <div className="mt-1 flex items-center justify-between text-xs text-muted-foreground">
                <span>Suggested: {currency.format(Number(suggestion.amount || 0))}</span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => form.setValue('min_payment_amount', Number((suggestion.amount || 0).toFixed(2)), { shouldDirty: true })}
                >
                  Use
                </Button>
              </div>
            ) : null}
          </InputBlock>
          <InputBlock label="Term months">
            <Input type="number" {...form.register('term_months')} />
          </InputBlock>
          <InputBlock label="Payment frequency">
            <Select
              value={form.watch('payment_frequency')}
              onValueChange={(value) =>
                form.setValue('payment_frequency', value, {
                  shouldDirty: true,
                })
              }
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {['monthly', 'biweekly', 'weekly', 'semi_monthly', 'quarterly', 'annual'].map((freq) => (
                  <SelectItem key={freq} value={freq}>
                    {freq.replace('_', ' ')}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </InputBlock>
          <InputBlock label="Opened date">
            <Input type="date" {...form.register('opened_date')} />
          </InputBlock>
          <InputBlock label="Maturity date">
            <Input type="date" {...form.register('maturity_date')} />
          </InputBlock>
          <div className="md:col-span-2 lg:col-span-3 flex items-center gap-3">
            <Button type="submit" disabled={!form.formState.isValid || createDebt.isPending}>
              {createDebt.isPending ? 'Saving…' : 'Create debt'}
            </Button>
            {createDebt.error && (
              <p className="text-sm text-destructive">
                {(createDebt.error as Error)?.message || 'Create failed'}
              </p>
            )}
          </div>
        </form>
      </DashboardSection>

      <DashboardSection
        title="Your debts"
        description="Update balances after payments or delete obligations that are fully settled."
      >
        {isLoading ? (
          <p className="text-sm text-muted-foreground">Loading debts…</p>
        ) : error ? (
          <p className="text-sm text-destructive">Error loading debts.</p>
        ) : debts && debts.length > 0 ? (
          <Card className="border-none bg-background">
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Balance</TableHead>
                    <TableHead>APR</TableHead>
                    <TableHead>Min method</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {debts.map((debt) => (
                    <DebtRow key={debt.id} debt={debt} />
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        ) : (
          <EmptyState
            title="No debts tracked"
            description="Add credit cards, loans, or upcoming obligations to unlock targeted payoff recommendations."
          />
        )}
      </DashboardSection>
    </DashboardShell>
  )
}

function InputBlock({
  label,
  error,
  children,
}: {
  label: string
  error?: string
  children: React.ReactNode
}) {
  return (
    <div className="space-y-2">
      <Label className={error ? 'text-destructive' : undefined}>{label}</Label>
      {children}
      {error ? <p className="text-xs text-destructive">{error}</p> : null}
    </div>
  )
}

function DebtRow({ debt }: { debt: Debt }) {
  const update = useUpdateDebt(debt.id)
  const del = useDeleteDebt(debt.id)

  return (
    <TableRow>
      <TableCell className="font-medium">{debt.name}</TableCell>
      <TableCell>{currency.format(Number(debt.balance ?? 0))}</TableCell>
      <TableCell>{`${(Number(debt.apr ?? 0) * 100).toFixed(2)}%`}</TableCell>
      <TableCell>
        <Badge variant="outline">{(debt as any).min_payment_method ?? '—'}</Badge>
      </TableCell>
      <TableCell className="flex justify-end gap-2">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => update.mutate({ name: `${debt.name} *` })}
        >
          Rename
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => del.mutate()}
        >
          Delete
        </Button>
      </TableCell>
    </TableRow>
  )
}
