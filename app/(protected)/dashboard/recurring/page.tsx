'use client'

import { useEffect, useMemo, useState } from 'react'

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
  useRecurring,
  useCreateRecurring,
  useUpdateRecurring,
  useDeleteRecurring,
  type Recurring,
} from '@/lib/hooks/recurring'
import { apiJson } from '@/lib/api'

const currency = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
})

const cadenceOptions = ['weekly', 'biweekly', 'semi_monthly', 'monthly', 'quarterly', 'annual']

export default function RecurringPage() {
  const { data, isLoading, error, refetch } = useRecurring()
  const create = useCreateRecurring()

  const [name, setName] = useState('')
  const [type, setType] = useState('expense')
  const [amount, setAmount] = useState('0')
  const [cadence, setCadence] = useState('monthly')
  const [nextDueAt, setNextDueAt] = useState('')
  const defaults = useMemo(
    () => ({ name: '', type: 'expense', amount: '0', cadence: 'monthly', nextDueAt: '' }),
    []
  )

  async function onCreate(event: React.FormEvent) {
    event.preventDefault()
    await create.mutateAsync({
      name,
      type,
      amount: Number(amount),
      cadence,
      next_due_at: nextDueAt ? new Date(nextDueAt).toISOString() : null,
    })
    setName(defaults.name)
    setType(defaults.type)
    setAmount(defaults.amount)
    setCadence(defaults.cadence)
    setNextDueAt(defaults.nextDueAt)
    refetch()
  }

  const list = data ?? []
  const totalExpense = list
    .filter((item) => item.type === 'expense')
    .reduce((sum, item) => sum + Number(item.amount ?? 0), 0)
  const totalIncome = list
    .filter((item) => item.type === 'income')
    .reduce((sum, item) => sum + Number(item.amount ?? 0), 0)

  return (
    <DashboardShell>
      <DashboardHeader
        title="Recurring schedules"
        description="Track predictable inflows and outflows to improve cash flow visibility and automation."
      />

      <DashboardSection
        title="Net cadence"
        description="Expenses are shown as positive amounts. Use negative income to model offsets if desired."
      >
        <Card className="border-none bg-background">
          <CardHeader>
            <CardTitle>Monthly cadence</CardTitle>
            <CardDescription>Income vs expenses by schedule.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <div>
              <p className="text-sm text-muted-foreground">Recurring expenses</p>
              <p className="text-2xl font-semibold">{currency.format(totalExpense)}</p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Recurring income</p>
              <p className="text-2xl font-semibold text-emerald-600">
                {currency.format(totalIncome)}
              </p>
            </div>
          </CardContent>
        </Card>
      </DashboardSection>

      <DashboardSection
        title="Create recurring item"
        description="Model payroll, rent, subscriptions, or transfers. These inform runway and buffer calculations."
      >
        <form className="grid gap-4 md:grid-cols-2 lg:grid-cols-5" onSubmit={onCreate}>
          <div className="space-y-2">
            <Label htmlFor="rec-name">Name</Label>
            <Input
              id="rec-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="e.g. Rent"
              required
            />
          </div>
          <div className="space-y-2">
            <Label>Type</Label>
            <Select value={type} onValueChange={setType}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="income">Income</SelectItem>
                <SelectItem value="expense">Expense</SelectItem>
                <SelectItem value="transfer">Transfer</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="rec-amount">Amount</Label>
            <Input
              id="rec-amount"
              type="number"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label>Cadence</Label>
            <Select value={cadence} onValueChange={setCadence}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {cadenceOptions.map((option) => (
                  <SelectItem key={option} value={option}>
                    {option.replace('_', ' ')}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="rec-next">Next due</Label>
            <Input
              id="rec-next"
              type="date"
              value={nextDueAt}
              onChange={(event) => setNextDueAt(event.target.value)}
            />
          </div>
          <div className="md:col-span-2 lg:col-span-5">
            <Button type="submit" disabled={create.isPending}>
              {create.isPending ? 'Saving…' : 'Create schedule'}
            </Button>
            {create.error && (
              <p className="mt-2 text-sm text-destructive">
                {(create.error as Error)?.message || 'Create failed'}
              </p>
            )}
          </div>
        </form>
      </DashboardSection>

      <DashboardSection
        title="Suggestions"
        description="Inferred from your recent transactions. Review and add as recurring items."
      >
        <Candidates onAdd={async (c) => {
          await create.mutateAsync({
            name: c.name,
            type: c.type,
            amount: Number(c.amount || 0),
            cadence: c.cadence,
            next_due_at: c.next_due_at || null,
          })
          refetch()
        }} />
      </DashboardSection>

      <DashboardSection
        title="Recurring ledger"
        description="Adjust schedules or delete runs that no longer apply. Postpone to delay the next due date."
      >
        {isLoading ? (
          <p className="text-sm text-muted-foreground">Loading recurring items…</p>
        ) : error ? (
          <p className="text-sm text-destructive">Failed to load recurring items.</p>
        ) : list.length > 0 ? (
          <Card className="border-none bg-background">
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Amount</TableHead>
                    <TableHead>Cadence</TableHead>
                    <TableHead>Next due</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {list.map((item) => (
                    <RecurringRow key={item.id} rc={item} onChanged={refetch} />
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        ) : (
          <EmptyState
            title="No schedules yet"
            description="Create recurring income or expenses to help Budgefy forecast buffers and alert on risk."
          />
        )}
      </DashboardSection>
    </DashboardShell>
  )
}

function RecurringRow({ rc, onChanged }: { rc: Recurring; onChanged: () => void }) {
  const update = useUpdateRecurring(rc.id)
  const del = useDeleteRecurring(rc.id)

  const postpone = () => {
    const base = rc.next_due_at ? new Date(rc.next_due_at) : new Date()
    const next = new Date(base.getTime() + 30 * 24 * 60 * 60 * 1000)
    update.mutate({ next_due_at: next.toISOString() }, { onSuccess: onChanged })
  }

  return (
    <TableRow>
      <TableCell className="font-medium">
        {(rc as any).name ?? '-'}
      </TableCell>
      <TableCell className="capitalize text-sm text-muted-foreground">{rc.type}</TableCell>
      <TableCell>{currency.format(Number(rc.amount ?? 0))}</TableCell>
      <TableCell className="uppercase text-xs text-muted-foreground">{rc.cadence}</TableCell>
      <TableCell>{rc.next_due_at ? new Date(rc.next_due_at).toLocaleDateString() : '—'}</TableCell>
      <TableCell className="flex justify-end gap-2">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => update.mutate({ name: `${(rc as any).name ?? '-' } *` }, { onSuccess: onChanged })}
        >
          Rename
        </Button>
        <Button variant="ghost" size="sm" onClick={postpone}>
          Postpone 30d
        </Button>
        <Button variant="ghost" size="sm" onClick={() => del.mutate(undefined, { onSuccess: onChanged })}>
          Delete
        </Button>
      </TableCell>
    </TableRow>
  )
}

// --- Suggestions component ---
type Candidate = {
  name: string
  type: 'income' | 'expense' | 'transfer'
  amount: number
  cadence: string
  next_due_at?: string | null
}
function Candidates({ onAdd }: { onAdd: (c: Candidate) => Promise<void> }) {
  const [items, setItems] = useState<Candidate[] | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function load() {
    setLoading(true)
    setError(null)
    try {
      const resp = await apiJson<{ ok: boolean; data?: { items: Candidate[] } }>(
        '/api/recurring/candidates',
        { method: 'GET' }
      )
      const list = (resp as any)?.data?.items || []
      setItems(list)
    } catch (e: any) {
      setError(e?.message || 'Failed to load suggestions')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [])
  if (loading && items == null) {
    return (
      <Card className="border-dashed">
        <CardContent className="p-4 text-sm text-muted-foreground">Loading suggestions…</CardContent>
      </Card>
    )
  }
  if (error) {
    return (
      <Card className="border-destructive/40">
        <CardContent className="p-4 text-sm text-destructive">{error}</CardContent>
      </Card>
    )
  }
  if (!items || items.length === 0) {
    return (
      <Card className="bg-muted/20">
        <CardContent className="p-4 text-sm text-muted-foreground">
          No suggestions found yet. Add transactions or connect accounts via Plaid, then refresh.
        </CardContent>
      </Card>
    )
  }
  return (
    <Card className="border-none bg-background">
      <CardContent className="p-0">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Amount</TableHead>
              <TableHead>Cadence</TableHead>
              <TableHead>Next due</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((c, i) => (
              <TableRow key={`${c.name}-${i}`}>
                <TableCell className="font-medium">{c.name}</TableCell>
                <TableCell className="capitalize text-sm text-muted-foreground">{c.type}</TableCell>
                <TableCell>{Number.isFinite(c.amount) ? Number(c.amount).toFixed(2) : '—'}</TableCell>
                <TableCell className="uppercase text-xs text-muted-foreground">{c.cadence}</TableCell>
                <TableCell>{c.next_due_at ? new Date(c.next_due_at).toLocaleDateString() : '—'}</TableCell>
                <TableCell className="text-right">
                  <Button size="sm" variant="outline" onClick={() => onAdd(c)}>Add</Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  )
}
