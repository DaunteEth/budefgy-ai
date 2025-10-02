'use client'

import { useMemo, useState } from 'react'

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
  useAssets,
  useCreateAsset,
  useUpdateAsset,
  useDeleteAsset,
  type Asset,
} from '@/lib/hooks/assets'

const assetTypes = [
  { value: 'security', label: 'Security' },
  { value: 'real_estate', label: 'Real estate' },
  { value: 'vehicle', label: 'Vehicle' },
  { value: 'cash', label: 'Cash' },
  { value: 'other', label: 'Other' },
]

const currency = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
})

export default function AssetsPage() {
  const { data, isLoading, error, refetch } = useAssets()
  const create = useCreateAsset()

  const [name, setName] = useState('')
  const [type, setType] = useState('other')
  const [value, setValue] = useState('0')
  const defaults = useMemo(() => ({ name: '', type: 'other', value: '0' }), [])

  async function onCreate(event: React.FormEvent) {
    event.preventDefault()
    await create.mutateAsync({ name, type, value: Number(value), source: 'manual' })
    setName(defaults.name)
    setType(defaults.type)
    setValue(defaults.value)
    refetch()
  }

  const list = data ?? []
  const total = list.reduce((sum, asset) => sum + Number(asset.value ?? 0), 0)

  return (
    <DashboardShell>
      <DashboardHeader
        title="Assets"
        description="Track investments, property, and other holdings to quantify progress toward goals."
      />

      <DashboardSection
        title="Snapshot"
        description="Balances reflect the latest manual updates or sync events."
      >
        <Card className="border-none bg-background">
          <CardHeader>
            <CardTitle>Total tracked assets</CardTitle>
            <CardDescription>Includes manually tracked holdings and any assets imported from linked accounts.</CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-semibold tracking-tight">
              {currency.format(total || 0)}
            </p>
            <p className="mt-2 text-sm text-muted-foreground">
              Add additional assets as you grow your portfolio to keep recommendations aware of your liquidity and collateral.
            </p>
          </CardContent>
        </Card>
      </DashboardSection>

      <DashboardSection
        title="Create asset"
        description="Manual assets are perfect for real estate, vehicles, or business equity where Plaid lacks coverage."
      >
        <form className="grid gap-4 md:grid-cols-2 lg:grid-cols-4" onSubmit={onCreate}>
          <div className="space-y-2">
            <Label htmlFor="asset-name">Name</Label>
            <Input
              id="asset-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="e.g. Vanguard brokerage"
              required
            />
          </div>
          <div className="space-y-2">
            <Label>Type</Label>
            <Select value={type} onValueChange={setType}>
              <SelectTrigger>
                <SelectValue placeholder="Select type" />
              </SelectTrigger>
              <SelectContent>
                {assetTypes.map((item) => (
                  <SelectItem key={item.value} value={item.value}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="asset-value">Value</Label>
            <Input
              id="asset-value"
              type="number"
              value={value}
              onChange={(event) => setValue(event.target.value)}
            />
          </div>
          <div className="md:col-span-2 lg:col-span-4 flex items-end">
            <Button type="submit" disabled={create.isPending} className="w-full md:w-auto">
              {create.isPending ? 'Creating…' : 'Create asset'}
            </Button>
          </div>
        </form>
        {create.error && (
          <p className="mt-2 text-sm text-destructive">
            {(create.error as Error)?.message || 'Create failed'}
          </p>
        )}
      </DashboardSection>

      <DashboardSection
        title="Tracked assets"
        description="Rename or adjust valuations to reflect current market conditions."
      >
        {isLoading ? (
          <p className="text-sm text-muted-foreground">Loading assets…</p>
        ) : error ? (
          <p className="text-sm text-destructive">Failed to load assets.</p>
        ) : list.length === 0 ? (
          <EmptyState
            title="No assets tracked"
            description="Add an asset above to begin tracking your broader portfolio."
          />
        ) : (
          <Card className="border-none bg-background">
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Value</TableHead>
                    <TableHead>Source</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {list.map((asset) => (
                    <AssetRow key={asset.id} asset={asset} onChanged={refetch} />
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

function AssetRow({ asset, onChanged }: { asset: Asset; onChanged: () => void }) {
  const update = useUpdateAsset(asset.id)
  const del = useDeleteAsset(asset.id)

  return (
    <TableRow>
      <TableCell className="font-medium">{asset.name || 'Untitled asset'}</TableCell>
      <TableCell className="text-sm capitalize text-muted-foreground">
        {asset.type ?? '—'}
      </TableCell>
      <TableCell>{currency.format(Number(asset.value ?? 0))}</TableCell>
      <TableCell>
        <Badge variant={asset.source === 'plaid' ? 'secondary' : 'outline'}>{asset.source}</Badge>
      </TableCell>
      <TableCell className="flex justify-end gap-2">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => update.mutate({ name: `${asset.name} *` }, { onSuccess: onChanged })}
        >
          Rename
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => update.mutate({ value: Number(asset.value ?? 0) + 100 }, { onSuccess: onChanged })}
        >
          +$100
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => del.mutate(undefined, { onSuccess: onChanged })}
        >
          Delete
        </Button>
      </TableCell>
    </TableRow>
  )
}
