'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { api } from '@/lib/client'
import { useMe } from '@/components/app-shell'
import { useToast } from '@/hooks/use-toast'
import {
  DEFAULT_PRICING_CATALOG,
  PRICING_UNITS,
  formatStartingPrice,
  type PricingCatalog,
  type PricingCategory,
  type PricingItem,
  type PricingUnit,
} from '@/lib/public-pricing'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Switch } from '@/components/ui/switch'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Skeleton } from '@/components/ui/skeleton'
import { Badge } from '@/components/ui/badge'
import { ExternalLink, Loader2, Plus, RotateCcw, Save, Tag, Trash2 } from 'lucide-react'

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
}

export default function AdminPricingPage() {
  const { me } = useMe()
  const { toast } = useToast()
  const roles = me?.roles?.length ? me.roles : (me ? [me.role] : [])
  const canEdit = roles.some(r => r === 'OWNER' || r === 'AGENCY_ADMIN')

  const [catalog, setCatalog] = useState<PricingCatalog | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [dirty, setDirty] = useState(false)

  useEffect(() => {
    api<{ catalog: PricingCatalog }>('/api/pricing?all=1')
      .then(d => setCatalog(d.catalog))
      .catch(e => setError(e instanceof Error ? e.message : 'Failed to load pricing catalog'))
  }, [])

  function updateCategory(catId: string, patch: Partial<PricingCategory>) {
    setCatalog(prev => prev ? {
      ...prev,
      categories: prev.categories.map(c => c.id === catId ? { ...c, ...patch } : c),
    } : prev)
    setDirty(true)
  }

  function updateItem(catId: string, itemId: string, patch: Partial<PricingItem>) {
    setCatalog(prev => prev ? {
      ...prev,
      categories: prev.categories.map(c => c.id === catId ? {
        ...c,
        items: c.items.map(i => i.id === itemId ? { ...i, ...patch } : i),
      } : c),
    } : prev)
    setDirty(true)
  }

  function addItem(catId: string) {
    setCatalog(prev => prev ? {
      ...prev,
      categories: prev.categories.map(c => {
        if (c.id !== catId) return c
        const nextOrder = c.items.reduce((m, i) => Math.max(m, i.sortOrder), 0) + 1
        return {
          ...c,
          items: [
            ...c.items,
            {
              id: makeId('svc'),
              name: 'New service package',
              description: 'Describe what is included at this starting tier.',
              priceInr: 10000,
              priceGbp: 200,
              unit: 'project',
              recurring: false,
              available: true,
              published: true,
              featured: false,
              enquiryService: c.items[0]?.enquiryService ?? 'Something else / not sure yet',
              sortOrder: nextOrder,
            },
          ],
        }
      }),
    } : prev)
    setDirty(true)
  }

  function removeItem(catId: string, itemId: string) {
    setCatalog(prev => prev ? {
      ...prev,
      categories: prev.categories.map(c => c.id === catId ? {
        ...c,
        items: c.items.filter(i => i.id !== itemId),
      } : c),
    } : prev)
    setDirty(true)
  }

  function addCategory() {
    setCatalog(prev => {
      if (!prev) return prev
      const idx = prev.categories.length + 1
      const id = makeId('cat')
      return {
        ...prev,
        categories: [
          ...prev.categories,
          {
            id,
            slug: id,
            name: 'New Service Category',
            shortName: 'New Category',
            tagline: 'Short tagline describing this category.',
            description: 'Overview description shown on the pricing and services pages.',
            href: '/pricing',
            published: false,
            sortOrder: idx,
            items: [],
          },
        ],
      }
    })
    setDirty(true)
  }

  function removeCategory(catId: string) {
    setCatalog(prev => prev && prev.categories.length > 1 ? {
      ...prev,
      categories: prev.categories.filter(c => c.id !== catId),
    } : prev)
    setDirty(true)
  }

  async function save() {
    if (!catalog) return
    setSaving(true)
    setError(null)
    try {
      const res = await api<{ catalog: PricingCatalog }>('/api/pricing', {
        method: 'PUT',
        body: catalog,
      })
      setCatalog(res.catalog)
      setDirty(false)
      toast({ title: 'Public pricing saved', description: 'Live website pricing has been updated.' })
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Failed to save pricing'
      setError(msg)
      toast({ title: 'Save failed', description: msg, variant: 'destructive' })
    } finally {
      setSaving(false)
    }
  }

  function resetToDefaults() {
    setCatalog(structuredClone(DEFAULT_PRICING_CATALOG))
    setDirty(true)
    toast({ title: 'Loaded default approved prices', description: 'Click Save changes to persist them.' })
  }

  if (!canEdit && me) {
    return (
      <Alert variant="destructive">
        <AlertTitle>Restricted</AlertTitle>
        <AlertDescription>Only the Founder or an Agency Admin can manage public website pricing.</AlertDescription>
      </Alert>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <Tag className="h-6 w-6 text-primary" /> Public Pricing
          </h1>
          <p className="text-sm text-muted-foreground">
            Manage independent India (INR) and United Kingdom (GBP) &ldquo;Starting from&rdquo; prices across the website. Prices are never FX-converted.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" asChild>
            <Link href="/pricing" target="_blank">
              View live /pricing <ExternalLink className="h-3.5 w-3.5 ml-1.5" />
            </Link>
          </Button>
          <Button variant="outline" size="sm" onClick={addCategory} disabled={!catalog}>
            <Plus className="h-4 w-4 mr-1" /> Add category
          </Button>
          <Button variant="outline" size="sm" onClick={resetToDefaults} disabled={!catalog || saving}>
            <RotateCcw className="h-4 w-4 mr-1" /> Reset defaults
          </Button>
          <Button size="sm" onClick={save} disabled={!catalog || saving || !dirty}>
            {saving ? <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> : <Save className="h-4 w-4 mr-1.5" />}
            {dirty ? 'Save changes' : 'Saved'}
          </Button>
        </div>
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertTitle>Pricing error</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {!catalog ? (
        <div className="space-y-4">
          <Skeleton className="h-28" />
          <Skeleton className="h-64" />
        </div>
      ) : (
        <>
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Pricing Conditions Note</CardTitle>
              <CardDescription>Shown below every public pricing table and preview.</CardDescription>
            </CardHeader>
            <CardContent>
              <Textarea
                rows={3}
                maxLength={1000}
                value={catalog.disclaimer}
                onChange={e => {
                  setCatalog({ ...catalog, disclaimer: e.target.value })
                  setDirty(true)
                }}
              />
            </CardContent>
          </Card>

          {catalog.categories.map(cat => (
            <Card key={cat.id}>
              <CardHeader className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <CardTitle className="text-lg">{cat.name}</CardTitle>
                    <Badge variant={cat.published ? 'default' : 'secondary'}>
                      {cat.published ? 'Visible on site' : 'Hidden'}
                    </Badge>
                    <span className="text-xs text-muted-foreground">{cat.items.length} services</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <label className="flex items-center gap-2 text-xs">
                      <Switch
                        checked={cat.published}
                        onCheckedChange={v => updateCategory(cat.id, { published: v })}
                      />
                      Published
                    </label>
                    <Button variant="outline" size="sm" onClick={() => addItem(cat.id)}>
                      <Plus className="h-3.5 w-3.5 mr-1" /> Add service
                    </Button>
                    {catalog.categories.length > 1 && (
                      <Button variant="ghost" size="icon" aria-label={`Remove ${cat.name}`} onClick={() => removeCategory(cat.id)}>
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    )}
                  </div>
                </div>
                <div className="grid gap-3 md:grid-cols-2">
                  <div className="space-y-1">
                    <Label>Category name</Label>
                    <Input value={cat.name} onChange={e => updateCategory(cat.id, { name: e.target.value })} />
                  </div>
                  <div className="space-y-1">
                    <Label>Tagline</Label>
                    <Input value={cat.tagline} onChange={e => updateCategory(cat.id, { tagline: e.target.value })} />
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                {cat.items.length === 0 ? (
                  <p className="text-sm text-muted-foreground py-4 text-center border border-dashed rounded-md">
                    No services in this category yet. Click &ldquo;Add service&rdquo; above.
                  </p>
                ) : (
                  cat.items.map(item => (
                    <div key={item.id} className="rounded-lg border p-4 space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="grid gap-3 flex-1 min-w-[260px] md:grid-cols-2">
                          <div className="space-y-1">
                            <Label>Service / Package name</Label>
                            <Input
                              value={item.name}
                              onChange={e => updateItem(cat.id, item.id, { name: e.target.value })}
                            />
                          </div>
                          <div className="space-y-1">
                            <Label>Billing unit</Label>
                            <Select
                              value={item.unit}
                              onValueChange={v => updateItem(cat.id, item.id, {
                                unit: v as PricingUnit,
                                recurring: v === 'month' ? true : item.recurring,
                              })}
                            >
                              <SelectTrigger><SelectValue /></SelectTrigger>
                              <SelectContent>
                                {PRICING_UNITS.map(u => (
                                  <SelectItem key={u} value={u}>
                                    {u === 'project' ? 'Per project' : u === 'month' ? 'Per month (/month)' : `Per ${u} (/${u})`}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                        </div>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Remove ${item.name}`}
                          onClick={() => removeItem(cat.id, item.id)}
                        >
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </div>

                      <div className="space-y-1">
                        <Label>Description</Label>
                        <Input
                          value={item.description}
                          onChange={e => updateItem(cat.id, item.id, { description: e.target.value })}
                        />
                      </div>

                      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                        <div className="space-y-1">
                          <Label>India price (INR ₹)</Label>
                          <Input
                            type="number"
                            min={0}
                            step="100"
                            value={item.priceInr}
                            onChange={e => updateItem(cat.id, item.id, { priceInr: Math.max(0, Number(e.target.value) || 0) })}
                          />
                          <p className="text-[11px] text-muted-foreground">{formatStartingPrice(item, 'IN')}</p>
                        </div>
                        <div className="space-y-1">
                          <Label>UK price (GBP £)</Label>
                          <Input
                            type="number"
                            min={0}
                            step="1"
                            value={item.priceGbp}
                            onChange={e => updateItem(cat.id, item.id, { priceGbp: Math.max(0, Number(e.target.value) || 0) })}
                          />
                          <p className="text-[11px] text-muted-foreground">{formatStartingPrice(item, 'GB')}</p>
                        </div>
                        <div className="space-y-1 lg:col-span-2">
                          <Label>Enquiry form mapping</Label>
                          <Input
                            value={item.enquiryService}
                            onChange={e => updateItem(cat.id, item.id, { enquiryService: e.target.value })}
                          />
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-5 pt-1 text-xs">
                        <label className="flex items-center gap-2">
                          <Switch
                            checked={item.published}
                            onCheckedChange={v => updateItem(cat.id, item.id, { published: v })}
                          />
                          Show on site
                        </label>
                        <label className="flex items-center gap-2">
                          <Switch
                            checked={item.available}
                            onCheckedChange={v => updateItem(cat.id, item.id, { available: v })}
                          />
                          Available
                        </label>
                        <label className="flex items-center gap-2">
                          <Switch
                            checked={item.recurring}
                            onCheckedChange={v => updateItem(cat.id, item.id, { recurring: v })}
                          />
                          Recurring
                        </label>
                        <label className="flex items-center gap-2">
                          <Switch
                            checked={item.featured}
                            onCheckedChange={v => updateItem(cat.id, item.id, { featured: v })}
                          />
                          Featured on home preview
                        </label>
                      </div>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          ))}
        </>
      )}
    </div>
  )
}
