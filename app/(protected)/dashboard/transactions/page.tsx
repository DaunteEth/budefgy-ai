'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { useTransactions, useCreateTransaction, useDeleteTransaction, type Transaction } from '@/lib/hooks/transactions'
import { useAccounts } from '@/lib/hooks/accounts'
import {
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
  Badge,
} from '@/components/ui'
import { DashboardHeader, DashboardSection, DashboardShell, EmptyState } from '@/components/layout/dashboard-shell'

const currency = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })

export default function TransactionsPage() {
  const [q, setQ] = useState('')
  const [source, setSource] = useState<string>('')
  const [limit] = useState(50)
  const params = useMemo(() => ({ q, source: source || null, limit }), [q, source, limit])
  const { data, isLoading, error, refetch } = useTransactions(params)
  const create = useCreateTransaction()
  const list = data ?? []

  const { data: accounts } = useAccounts()
  const manualAccounts = (accounts || []).filter((a) => a.source !== 'plaid')
  const [accountId, setAccountId] = useState<string>('')
  const [amount, setAmount] = useState<string>('0')
  const [description, setDescription] = useState<string>('')
  const [category, setCategory] = useState<string>('')
  const [occurredAt, setOccurredAt] = useState<string>('')
  const [pending, setPending] = useState<boolean>(false)

  async function onCreate(e: React.FormEvent) {
    e.preventDefault()
    if (!accountId) { alert('Select a manual account'); return }
    try {
      await create.mutateAsync({
        account_id: accountId,
        amount: Number(amount),
        description: description || null,
        category: category || null,
        occurred_at: occurredAt || undefined,
        pending,
      })
      setAmount('0'); setDescription(''); setCategory(''); setOccurredAt(''); setPending(false)
      refetch()
    } catch (err: any) { alert(err?.message || 'Create failed') }
  }


  return (
    <DashboardShell>
      <DashboardHeader
        title="Transactions"
        description="Browse and filter your recent activity. Plaid-synced items are read-only; manual entries can be edited."
        actions={
          <div className="flex gap-2">
            <Input
              placeholder="Search description or merchant"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              className="w-64"
            />
            <Select value={source === '' ? 'all' : source} onValueChange={(v) => setSource(v === 'all' ? '' : v)}>
              <SelectTrigger className="w-40">
                <SelectValue placeholder="Source" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All sources</SelectItem>
                <SelectItem value="manual">Manual</SelectItem>
                <SelectItem value="plaid">Plaid</SelectItem>
              </SelectContent>
            </Select>
            <Button variant="outline" onClick={() => refetch()}>Refresh</Button>
          </div>
        }
      />

      <DashboardSection title="Add manual transaction" description="Post an entry to a manual account. Plaid-synced accounts are read-only.">
        <form onSubmit={onCreate} className="grid gap-4 md:grid-cols-2 lg:grid-cols-6">
          <div className="space-y-2 lg:col-span-2">
            <Label>Account (manual only)</Label>
            <Select value={accountId} onValueChange={setAccountId}>
              <SelectTrigger>
                <SelectValue placeholder={manualAccounts.length ? 'Select account' : 'No manual accounts found'} />
              </SelectTrigger>
              <SelectContent>
                {manualAccounts.map((a) => (
                  <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Amount ($)</Label>
            <Input type="number" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>Description</Label>
            <Input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="e.g. Coffee" />
          </div>
          <div className="space-y-2">
            <Label>Category</Label>
            <Input value={category} onChange={(e) => setCategory(e.target.value)} placeholder="e.g. Dining" />
          </div>
          <div className="space-y-2">
            <Label>Date</Label>
            <Input type="date" value={occurredAt} onChange={(e) => setOccurredAt(e.target.value)} />
          </div>
          <div className="flex items-center gap-2">
            <input id="tx-pending" type="checkbox" checked={pending} onChange={(e) => setPending(e.target.checked)} />
            <Label htmlFor="tx-pending">Pending</Label>
          </div>
          <div className="lg:col-span-6">
            <Button type="submit" disabled={!accountId || create.isPending}>
              {create.isPending ? 'Creating…' : 'Create transaction'}
            </Button>
          </div>
        </form>
      </DashboardSection>

      <DashboardSection title="Recent activity" description="Newest first. Use filters above to refine.">
        {isLoading ? (
          <p className="text-sm text-muted-foreground">Loading transactions…</p>
        ) : error ? (
          <p className="text-sm text-destructive">Failed to load transactions.</p>
        ) : list.length === 0 ? (
          <EmptyState
            title="No transactions yet"
            description="Connect a bank via Plaid or add manual entries to populate this feed."
            action={<Button asChild><Link href="/dashboard/accounts">Connect accounts</Link></Button>}
          />
        ) : (
          <Card className="border-none bg-background">
            <CardHeader>
              <CardTitle className="text-base">Latest {Math.min(list.length, limit)} transactions</CardTitle>
              <CardDescription>Amounts are shown as positive numbers; credits may display negative values from source.</CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Description</TableHead>
                    <TableHead>Category</TableHead>
                    <TableHead>Source</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {list.map((tx) => (
                    <TransactionRow key={tx.id} tx={tx} onChanged={refetch} />
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        )}
      </DashboardSection>
    </DashboardShell>
  )
}

function TransactionRow({ tx, onChanged }: { tx: Transaction; onChanged: () => void }) {
  const del = useDeleteTransaction(tx.id)
  return (
    <TableRow>
      <TableCell className="whitespace-nowrap text-sm">
        {tx.occurred_at ? new Date(tx.occurred_at).toLocaleDateString() : '—'}
      </TableCell>
      <TableCell className="text-sm">{tx.description || (tx as any).merchant || '—'}</TableCell>
      <TableCell className="text-xs text-muted-foreground">{tx.category || '—'}</TableCell>
      <TableCell>
        <Badge variant={tx.source === 'plaid' ? 'secondary' : 'outline'}>{tx.source}</Badge>
      </TableCell>
      <TableCell className="text-right font-medium">
        {currency.format(Number(tx.amount || 0))}
      </TableCell>
      <TableCell className="text-right">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => del.mutate(undefined, { onSuccess: onChanged })}
          disabled={tx.source === 'plaid' || del.isPending}
          title={tx.source === 'plaid' ? 'Read-only (Plaid)' : 'Delete'}
        >
          {del.isPending ? 'Deleting…' : 'Delete'}
        </Button>
      </TableCell>
    </TableRow>
  )
}
