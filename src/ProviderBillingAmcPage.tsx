import { useCallback, useEffect, useState } from 'react';
import { createPortalModulesApi, type PortalRecord } from '@manacommunityapp/api-sdk';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, EmptyState, Input, NotificationBanner, PageHeader, Spinner, StatCard } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';
import { countOf, NO_PROBLEMS, trackLoads } from './lib/loadProblems';
import { LoadProblemsBanner } from './lib/LoadProblemsBanner';

const ext = createPortalModulesApi(api);
type ProviderTab = 'invoices' | 'amc-plans' | 'materials' | 'work-orders';

function textOf(row: PortalRecord, ...keys: string[]): string {
  for (const key of keys) {
    const v = row[key];
    if (v !== undefined && v !== null && String(v).trim() !== '') return String(v);
  }
  return '-';
}

export default function ProviderBillingAmcPage({ providerId }: { providerId: number | string }) {
  const [tab, setTab] = useState<ProviderTab>('invoices');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ variant: 'success' | 'error'; text: string } | null>(null);

  const [problems, setProblems] = useState(NO_PROBLEMS);

  const [invoices, setInvoices] = useState<PortalRecord[]>([]);
  const [payments, setPayments] = useState<PortalRecord[]>([]);
  const [amcPlans, setAmcPlans] = useState<PortalRecord[]>([]);
  const [materials, setMaterials] = useState<PortalRecord[]>([]);
  const [workOrders, setWorkOrders] = useState<PortalRecord[]>([]);

  const [planName, setPlanName] = useState('');
  const [planPrice, setPlanPrice] = useState('');
  const [materialName, setMaterialName] = useState('');
  const [materialCost, setMaterialCost] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [invoiceAmount, setInvoiceAmount] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const loads = trackLoads();
      const [plans, parts, paid, orders, issued] = await Promise.all([
        loads.load('AMC plans', ext.listProviderAmcPlans(providerId), []),
        loads.load('materials', ext.listProviderMaterials(providerId), []),
        loads.load('settlements', ext.listVendorPayments(), []),
        loads.load('work orders', ext.listVendorWorkOrders(), []),
        loads.load('invoices', ext.listVendorGstInvoices(), []),
      ]);
      setAmcPlans(plans);
      setMaterials(parts);
      setPayments(paid);
      setWorkOrders(orders);
      setInvoices(issued);
      setProblems(loads.problems());
    } finally {
      setLoading(false);
    }
  }, [providerId]);

  useEffect(() => { void loadAll(); }, [loadAll]);

  async function runAction(msg: string, fn: () => Promise<unknown>) {
    setBusy(true);
    setNotice(null);
    try {
      await fn();
      setNotice({ variant: 'success', text: msg });
      await loadAll();
    } catch (err) {
      setNotice({ variant: 'error', text: err instanceof Error ? err.message : 'Request failed' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Provider Invoices, AMC Plans & Materials"
        description="Issue GST invoices, track settled payouts, publish annual maintenance packages, and log field consumables."
      />

      {notice && <NotificationBanner variant={notice.variant} onDismiss={() => setNotice(null)}>{notice.text}</NotificationBanner>}

      <LoadProblemsBanner problems={problems} onRetry={() => void loadAll()} />

      <div className="grid gap-4 md:grid-cols-4">
        <StatCard label="Invoices" value={countOf(problems, invoices.length, 'invoices')} />
        <StatCard label="Settlements" value={countOf(problems, payments.length, 'settlements')} />
        <StatCard label="AMC Plans" value={countOf(problems, amcPlans.length, 'AMC plans')} />
        <StatCard label="Materials" value={countOf(problems, materials.length, 'materials')} helper={`Work Orders: ${countOf(problems, workOrders.length, 'work orders')}`} />
      </div>

      <div className="flex flex-wrap gap-2">
        {(
          [
            ['invoices', 'GST Invoices & Payments'],
            ['amc-plans', 'AMC Service Plans'],
            ['materials', 'Parts & Materials'],
            ['work-orders', 'Work Orders'],
          ] as Array<[ProviderTab, string]>
        ).map(([id, label]) => (
          <Button key={id} variant={tab === id ? 'primary' : 'outline'} size="sm" onClick={() => setTab(id)}>{label}</Button>
        ))}
      </div>

      {loading ? <div className="grid min-h-40 place-items-center"><Spinner label="Loading provider billing & AMC" /></div> : null}

      {!loading && tab === 'invoices' && (
        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Create Service Invoice</CardTitle></CardHeader>
            <CardContent className="flex flex-wrap gap-3">
              <Input placeholder="Client / Unit name" value={customerName} onChange={(e) => setCustomerName(e.target.value)} className="max-w-xs" />
              <Input type="number" placeholder="Amount INR" value={invoiceAmount} onChange={(e) => setInvoiceAmount(e.target.value)} className="max-w-xs" />
              <Button disabled={busy || !customerName.trim()} onClick={() => void runAction('GST invoice created.', async () => {
                await ext.createVendorGstInvoice({ customerName: customerName.trim(), totalAmount: Number(invoiceAmount) || 0 });
                setCustomerName(''); setInvoiceAmount('');
              })}>Issue Invoice</Button>
            </CardContent>
          </Card>

          <div className="grid gap-3 md:grid-cols-2">
            {problems.failed.has('invoices') ? null : invoices.length === 0 ? <EmptyState title="No invoices yet" description="Generated GST invoices appear here." /> : invoices.map((inv, idx) => (
              <Card key={String(inv.id ?? idx)}><CardContent className="flex items-center justify-between p-4 text-sm">
                <div><p className="font-semibold">{textOf(inv, 'invoiceNumber', 'customerName')}</p><p className="text-xs text-slate-500">INR {textOf(inv, 'totalAmount', 'amount')} · {textOf(inv, 'status')}</p></div>
                <Button size="sm" variant="outline" disabled={busy} onClick={() => void runAction('Invoice marked paid.', () => ext.markVendorGstInvoicePaid(String(inv.id ?? idx)))}>Mark Paid</Button>
              </CardContent></Card>
            ))}
          </div>
        </div>
      )}

      {!loading && tab === 'amc-plans' && (
        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Create AMC Plan</CardTitle></CardHeader>
            <CardContent className="flex flex-wrap gap-3">
              <Input placeholder="Plan name (e.g. Annual AC Service)" value={planName} onChange={(e) => setPlanName(e.target.value)} className="max-w-xs" />
              <Input type="number" placeholder="Annual Price INR" value={planPrice} onChange={(e) => setPlanPrice(e.target.value)} className="max-w-xs" />
              <Button disabled={busy || !planName.trim()} onClick={() => void runAction('AMC plan published.', async () => {
                await ext.createProviderAmcPlan({ providerId, name: planName.trim(), price: Number(planPrice) || 0 });
                setPlanName(''); setPlanPrice('');
              })}>Add AMC Plan</Button>
            </CardContent>
          </Card>
          <div className="grid gap-3 md:grid-cols-2">
            {amcPlans.map((p, idx) => (
              <Card key={String(p.id ?? idx)}><CardContent className="flex items-center justify-between p-4 text-sm">
                <span>{textOf(p, 'name', 'title')}</span>
                <Badge>INR {textOf(p, 'price')}</Badge>
              </CardContent></Card>
            ))}
          </div>
        </div>
      )}

      {!loading && tab === 'materials' && (
        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Add Service Material</CardTitle></CardHeader>
            <CardContent className="flex flex-wrap gap-3">
              <Input placeholder="Part / material name" value={materialName} onChange={(e) => setMaterialName(e.target.value)} className="max-w-xs" />
              <Input type="number" placeholder="Unit cost INR" value={materialCost} onChange={(e) => setMaterialCost(e.target.value)} className="max-w-xs" />
              <Button disabled={busy || !materialName.trim()} onClick={() => void runAction('Material saved.', async () => {
                await ext.createProviderMaterial({ providerId, name: materialName.trim(), unitCost: Number(materialCost) || 0 });
                setMaterialName(''); setMaterialCost('');
              })}>Save Part</Button>
            </CardContent>
          </Card>
          <div className="grid gap-3 md:grid-cols-2">
            {materials.map((m, idx) => (
              <Card key={String(m.id ?? idx)}><CardContent className="flex items-center justify-between p-4 text-sm">
                <span>{textOf(m, 'name')}</span>
                <Badge>INR {textOf(m, 'unitCost', 'price')}</Badge>
              </CardContent></Card>
            ))}
          </div>
        </div>
      )}

      {!loading && tab === 'work-orders' && (
        <div className="grid gap-3 md:grid-cols-2">
          {problems.failed.has('work orders') ? null : workOrders.length === 0 ? <EmptyState title="No vendor work orders" description="Assigned maintenance work orders appear here." /> : workOrders.map((w, idx) => (
            <Card key={String(w.id ?? idx)}><CardContent className="flex items-center justify-between p-4 text-sm">
              <span>{textOf(w, 'title', 'workOrderNumber')}</span>
              <Badge>{textOf(w, 'status')}</Badge>
            </CardContent></Card>
          ))}
        </div>
      )}
    </div>
  );
}
