'use client'

import { useEffect, useMemo, useState } from 'react'
import { Badge, Button, Card, CardContent, Input, Label, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui'
import { DashboardHeader, DashboardSection, DashboardShell, EmptyState } from '@/components/layout/dashboard-shell'
import { apiJson } from '@/lib/api'
import { useAccounts, useCreateAccount, useUpdateAccount, useDeleteAccount, type Account } from '@/lib/hooks/accounts'

declare global { interface Window { Plaid?: any } }

const classes: Array<{ value: Account['class']; label: string }> = [
  { value: 'depository', label: 'Depository' },
  { value: 'investment', label: 'Investment' },
  { value: 'credit', label: 'Credit' },
  { value: 'loan', label: 'Loan' },
  { value: 'debt', label: 'Debt' },
  { value: 'cash', label: 'Cash' },
  { value: 'other', label: 'Other' },
]

const currency = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 0,
})

export default function AccountsPage() {
  const { data: accounts, isLoading, error, refetch } = useAccounts()
  const create = useCreateAccount()
  const [linkReady, setLinkReady] = useState(false)

  const [name, setName] = useState('')
  const [cls, setCls] = useState<Account['class']>('depository')
  const [currencyCode, setCurrency] = useState('USD')
  const [balance, setBalance] = useState('0')

  const defaults = useMemo(
    () => ({ name: '', cls: 'depository' as Account['class'], currency: 'USD', balance: '0' }),
    []
  )

  useEffect(() => {
    if (typeof window === 'undefined') return
    if ((window as any).Plaid) {
      setLinkReady(true)
      return
    }
    const script = document.createElement('script')
    script.src = 'https://cdn.plaid.com/link/v2/stable/link-initialize.js'
    script.async = true
    script.onload = () => setLinkReady(true)
    document.body.appendChild(script)
    return () => {
      try { document.body.removeChild(script) } catch {}
    }
  }, [])

  async function linkPlaid() {
    try {
      const resp = await apiJson<any>('/api/plaid/link-token', { method: 'POST' })
      const link_token = resp?.link_token ?? resp?.data?.link_token
      if (!link_token) throw new Error(resp?.error || 'Missing link token')
      const handler = (window as any).Plaid?.create({
        token: link_token,
        onSuccess: async (public_token: string) => {
          await apiJson('/api/plaid/exchange', {
            method: 'POST',
            body: JSON.stringify({ public_token }),
          })
          await apiJson('/api/plaid/sync', { method: 'POST' })
          refetch()
        },
      })
      handler?.open?.()
    } catch (err) {
      console.error('Plaid link failed', err)
    }
  }

  async function onCreateManual(e: React.FormEvent) {
    e.preventDefault()
    await create.mutateAsync({
      name,
      class: cls,
      currency: currencyCode,
      source: 'manual',
      balance: Number(balance),
    })
    setName(defaults.name)
    setCls(defaults.cls)
    setCurrency(defaults.currency)
    setBalance(defaults.balance)
    refetch()
  }

  return (
    <DashboardShell>
      <DashboardHeader
        title="Accounts"
        description="Link financial institutions or create manual accounts to capture balances across your portfolio."
        actions={
          <Button onClick={linkPlaid} disabled={!linkReady} className="gap-2">
            Connect via Plaid
          </Button>
        }
      />

      <DashboardSection
        title="Create manual account"
        description="Use manual accounts for assets that cannot be synced or to stage planning scenarios."
      >
        <form className="grid gap-4 md:grid-cols-2 lg:grid-cols-4" onSubmit={onCreateManual}>
          <div className="space-y-2">
            <Label htmlFor="account-name">Name</Label>
            <Input
              id="account-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="e.g. Marcus savings"
              required
            />
          </div>
          <div className="space-y-2">
            <Label>Class</Label>
            <Select value={cls} onValueChange={(value) => setCls(value as Account['class'])}>
              <SelectTrigger>
                <SelectValue placeholder="Select class" />
              </SelectTrigger>
              <SelectContent>
                {classes.map((item) => (
                  <SelectItem key={item.value} value={item.value}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="account-currency">Currency</Label>
            <Input
              id="account-currency"
              value={currencyCode}
              onChange={(event) => setCurrency(event.target.value.toUpperCase())}
              maxLength={3}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="account-balance">Balance</Label>
            <Input
              id="account-balance"
              type="number"
              value={balance}
              onChange={(event) => setBalance(event.target.value)}
            />
          </div>
          <div className="md:col-span-2 lg:col-span-4">
            <Button type="submit" disabled={create.isPending} className="w-full md:w-auto">
              {create.isPending ? 'Creating…' : 'Create account'}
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
        title="Linked accounts"
        description="Rename, adjust, or remove entries. Plaid sourced accounts can be managed from within Plaid Link."
      >
        {isLoading ? (
          <p className="text-sm text-muted-foreground">Loading accounts…</p>
        ) : error ? (
          <p className="text-sm text-destructive">Failed to load accounts.</p>
        ) : accounts && accounts.length > 0 ? (
          <Card className="overflow-hidden border-none bg-background">
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Class</TableHead>
                    <TableHead>Balance</TableHead>
                    <TableHead>Source</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {accounts.map((account) => (
                    <AccountRow key={account.id} account={account} onChanged={refetch} />
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        ) : (
          <EmptyState
            title="No accounts yet"
            description="Connect a financial institution or add a manual account to begin tracking balances."
          />
        )}
      </DashboardSection>
    </DashboardShell>
  )
}

function AccountRow({ account, onChanged }: { account: Account; onChanged: () => void }) {
  const update = useUpdateAccount(account.id)
  const del = useDeleteAccount(account.id)

  const balance = currency.format(Number(account.balance ?? 0))

  return (
    <TableRow>
      <TableCell className="max-w-[200px] truncate font-medium">
        {account.name || 'Untitled account'}
      </TableCell>
      <TableCell className="capitalize text-sm text-muted-foreground">
        {account.class}
      </TableCell>
      <TableCell>{balance}</TableCell>
      <TableCell>
        <Badge variant={account.source === 'plaid' ? 'secondary' : 'outline'}>{account.source}</Badge>
      </TableCell>
      <TableCell className="flex justify-end gap-2">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => update.mutate({ name: `${account.name} *` }, { onSuccess: onChanged })}
        >
          Rename
        </Button>
        <Button
          variant="ghost"
          size="sm"
          disabled={account.source === 'plaid'}
          onClick={() => del.mutate(undefined, { onSuccess: onChanged })}
        >
          Delete
        </Button>
      </TableCell>
    </TableRow>
  )
}
