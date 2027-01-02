import { useCallback, useEffect, useState } from 'react';
import { createPortalModulesApi, type PortalRecord } from '@manacommunityapp/api-sdk';
import { api } from './lib/api';
import { countOf, NO_PROBLEMS, trackLoads } from './lib/loadProblems';
import { LoadProblemsBanner } from './lib/LoadProblemsBanner';
import {
  FeedbackBanner,
  MaterialIcon,
  PortalEmptyState,
  PortalErrorState,
  PortalLoadingSkeleton,
  SectionTabs,
  StatusBadge,
  type StatusTone,
} from './components/PortalUi';

const ext = createPortalModulesApi(api);
/** Payments to this person's own vendor account; none when they have no vendor account. */
async function ownVendorPayments(): Promise<PortalRecord[]> {
  try {
    const page = await api.get<{ content?: PortalRecord[] } | PortalRecord[]>('/vendor/payments/mine?size=50');
    return Array.isArray(page) ? page : (page.content ?? []);
  } catch (cause) {
    if ((cause as { status?: number }).status === 404) return [];
    throw cause;
  }
}

/** Kept for people the society has registered as a vendor. */
const VENDOR_ONLY = ['invoices', 'work orders'];

type ProviderTab = 'invoices' | 'amc-plans' | 'materials' | 'work-orders';

const fieldClass =
  'h-10 w-full rounded-lg border border-[#C3C6D7] bg-[#FFFFFF] px-3 text-xs text-[#131B2E] placeholder:text-[#64748B] focus:border-[#004AC6] focus:outline-none focus:ring-2 focus:ring-[#004AC6]/20';

function textOf(row: PortalRecord, ...keys: string[]): string {
  for (const key of keys) {
    const v = row[key];
    if (v !== undefined && v !== null && String(v).trim() !== '') return String(v);
  }
  return '-';
}

function billingTone(status: string): StatusTone {
  const upper = status.toUpperCase();
  if (upper.includes('PAID') || upper.includes('SETTLED') || upper.includes('COMPLET')) return 'success';
  if (upper.includes('CANCEL') || upper.includes('FAIL')) return 'error';
  if (upper.includes('PEND') || upper.includes('UNPAID')) return 'warning';
  return 'info';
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
  const [materialUnit, setMaterialUnit] = useState('PIECE');
  const [customerName, setCustomerName] = useState('');
  const [invoiceLines, setInvoiceLines] = useState<Array<{ description: string; quantity: string; rate: string; gstRate: string }>>([
    { description: '', quantity: '1', rate: '', gstRate: '18' },
  ]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const loads = trackLoads();
      const [plans, parts, paid, orders, issued] = await Promise.all([
        loads.load('AMC plans', ext.listProviderAmcPlans(providerId), []),
        loads.load('materials', ext.listProviderMaterials(providerId), []),
        loads.load('settlements', ownVendorPayments(), []),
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

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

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
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h2 className="font-heading text-xl font-bold tracking-tight text-[#131B2E]">
            Billing &amp; Maintenance Plans
          </h2>
          <p className="text-xs text-[#434655]">
            Manage GST invoices, annual maintenance contracts, parts catalog, and vendor work orders.
          </p>
        </div>
        <button
          type="button"
          disabled={loading || busy}
          onClick={() => void loadAll()}
          className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#C3C6D7] bg-[#FAF8FF] px-4 text-xs font-semibold text-[#131B2E] transition-colors hover:bg-[#F2F3FF] disabled:opacity-50"
        >
          <MaterialIcon name="refresh" className="text-[18px]" />
          <span>Refresh Billing</span>
        </button>
      </div>

      {notice ? (
        <FeedbackBanner variant={notice.variant} onDismiss={() => setNotice(null)}>
          {notice.text}
        </FeedbackBanner>
      ) : null}

      <LoadProblemsBanner
        problems={{ ...problems, refused: problems.refused.filter((name) => !VENDOR_ONLY.includes(name)) }}
        onRetry={() => void loadAll()}
      />

      {/* 4 Summary Cards */}
      <section aria-label="Billing summary" className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <article className="flex flex-col justify-between gap-2 rounded-xl border border-[#C3C6D7] bg-[#FAF8FF] p-5 shadow-xs">
          <span className="text-xs font-medium text-[#434655]">GST Invoices</span>
          <span className="font-heading text-base font-bold text-[#131B2E] tabular-nums">
            {countOf(problems, invoices.length, 'invoices')}
          </span>
          <span className="text-xs text-[#434655]">Issued GST records</span>
        </article>
        <article className="flex flex-col justify-between gap-2 rounded-xl border border-[#C3C6D7] bg-[#FAF8FF] p-5 shadow-xs">
          <span className="text-xs font-medium text-[#434655]">Settlements</span>
          <span className="font-heading text-base font-bold text-[#131B2E] tabular-nums">
            {countOf(problems, payments.length, 'settlements')}
          </span>
          <span className="text-xs font-medium text-[#006247]">Tracked payouts</span>
        </article>
        <article className="flex flex-col justify-between gap-2 rounded-xl border border-[#C3C6D7] bg-[#FAF8FF] p-5 shadow-xs">
          <span className="text-xs font-medium text-[#434655]">AMC Service Plans</span>
          <span className="font-heading text-base font-bold text-[#131B2E] tabular-nums">
            {countOf(problems, amcPlans.length, 'AMC plans')}
          </span>
          <span className="text-xs text-[#434655]">Active in workspace</span>
        </article>
        <article className="flex flex-col justify-between gap-2 rounded-xl border border-[#C3C6D7] bg-[#FAF8FF] p-5 shadow-xs">
          <span className="text-xs font-medium text-[#434655]">Materials &amp; Parts</span>
          <span className="font-heading text-base font-bold text-[#131B2E] tabular-nums">
            {countOf(problems, materials.length, 'materials')}
          </span>
          <span className="text-xs text-[#434655] tabular-nums">
            Work Orders: {countOf(problems, workOrders.length, 'work orders')}
          </span>
        </article>
      </section>

      <SectionTabs
        label="Invoices and AMC sections"
        activeTab={tab}
        onChange={setTab}
        tabs={[
          { id: 'invoices', label: 'GST Invoices & Payments' },
          { id: 'amc-plans', label: 'AMC Service Plans' },
          { id: 'materials', label: 'Parts & Materials' },
          ...(problems.refused.includes('work orders') ? [] : [{ id: 'work-orders' as const, label: 'Work Orders' }]),
        ]}
      />

      {loading ? <PortalLoadingSkeleton label="Loading provider billing and AMC" cards={2} /> : null}

      {!loading && tab === 'invoices' && problems.refused.includes('invoices') ? (
        <PortalEmptyState
          icon="receipt_long"
          title="GST invoices need a vendor account"
          description="Ask your society office to register you as a vendor. You can then issue GST invoices here."
        />
      ) : null}

      {!loading && tab === 'invoices' && !problems.refused.includes('invoices') ? (
        <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-12">
          <section className="flex flex-col gap-4 rounded-xl border border-[#C3C6D7] bg-[#FAF8FF] p-6 shadow-xs xl:col-span-4">
            <h3 className="font-heading text-sm font-bold text-[#131B2E]">Create GST Invoice</h3>
            <div className="flex flex-col gap-4">
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-[#131B2E]">Client / unit name</span>
                <input
                  placeholder="e.g., Meera Nair — Tower B 404"
                  className={fieldClass}
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                />
              </label>
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-[#131B2E]">Line items</span>
                  <button
                    type="button"
                    className="text-xs font-semibold text-[#004AC6] hover:underline"
                    onClick={() => setInvoiceLines((prev) => [...prev, { description: '', quantity: '1', rate: '', gstRate: '18' }])}
                  >
                    + Add line
                  </button>
                </div>
                {invoiceLines.map((line, lineIdx) => (
                  <div key={lineIdx} className="space-y-2 rounded-lg border border-[#DCE2F2] bg-white p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-[#434655]">Item #{lineIdx + 1}</span>
                      {invoiceLines.length > 1 ? (
                        <button
                          type="button"
                          className="text-[11px] font-medium text-[#B91C1C] hover:underline"
                          onClick={() => setInvoiceLines((prev) => prev.filter((_, i) => i !== lineIdx))}
                        >
                          Remove
                        </button>
                      ) : null}
                    </div>
                    <input
                      placeholder="Work or item description"
                      maxLength={200}
                      className={fieldClass}
                      value={line.description}
                      onChange={(e) => setInvoiceLines((prev) => prev.map((row, i) => (i === lineIdx ? { ...row, description: e.target.value } : row)))}
                    />
                    <div className="grid grid-cols-3 gap-2">
                      <label className="flex flex-col gap-1">
                        <span className="text-[11px] text-[#434655]">Qty</span>
                        <input
                          type="number"
                          min={1}
                          className={`${fieldClass} tabular-nums`}
                          value={line.quantity}
                          onChange={(e) => setInvoiceLines((prev) => prev.map((row, i) => (i === lineIdx ? { ...row, quantity: e.target.value } : row)))}
                        />
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className="text-[11px] text-[#434655]">Rate (INR)</span>
                        <input
                          type="number"
                          min={0.01}
                          step="0.01"
                          placeholder="1250"
                          className={`${fieldClass} tabular-nums`}
                          value={line.rate}
                          onChange={(e) => setInvoiceLines((prev) => prev.map((row, i) => (i === lineIdx ? { ...row, rate: e.target.value } : row)))}
                        />
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className="text-[11px] text-[#434655]">GST %</span>
                        <select
                          className={fieldClass}
                          value={line.gstRate}
                          onChange={(e) => setInvoiceLines((prev) => prev.map((row, i) => (i === lineIdx ? { ...row, gstRate: e.target.value } : row)))}
                        >
                          {['0', '0.25', '3', '5', '12', '18', '28'].map((rate) => <option key={rate} value={rate}>{rate}%</option>)}
                        </select>
                      </label>
                    </div>
                  </div>
                ))}
              </div>
              <button
                type="button"
                disabled={
                  busy ||
                  !customerName.trim() ||
                  invoiceLines.some((l) => !l.description.trim() || !(Number(l.quantity) > 0) || !(Number(l.rate) > 0))
                }
                onClick={() =>
                  void runAction('GST invoice created.', async () => {
                    await ext.createVendorGstInvoice({
                      buyerName: customerName.trim(),
                      lines: invoiceLines.map((l) => ({
                        description: l.description.trim(),
                        quantity: Number(l.quantity) || 1,
                        rate: Number(l.rate),
                        gstRate: Number(l.gstRate),
                      })),
                    });
                    setCustomerName('');
                    setInvoiceLines([{ description: '', quantity: '1', rate: '', gstRate: '18' }]);
                  })
                }
                className="inline-flex h-10 items-center justify-center rounded-lg bg-[#004AC6] px-4 text-xs font-semibold text-white transition-opacity hover:opacity-95 disabled:opacity-50"
              >
                Issue Invoice
              </button>
            </div>
          </section>

          <section className="flex flex-col gap-3 xl:col-span-8">
            {problems.failed.has('invoices') ? (
              <PortalErrorState
                title="GST invoices unavailable"
                message="Could not load your GST invoices right now."
                onRetry={() => void loadAll()}
              />
            ) : invoices.length === 0 ? (
              <PortalEmptyState
                icon="receipt_long"
                title="No invoices yet"
                description="Generated GST invoices appear here."
              />
            ) : (
              invoices.map((inv, idx) => {
                const status = textOf(inv, 'status');
                const isPaid = ['PAID', 'CANCELLED'].includes(status.toUpperCase());
                return (
                  <article
                    key={String(inv.id ?? idx)}
                    className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#C3C6D7] bg-[#FAF8FF] p-5 shadow-xs"
                  >
                    <div className="flex flex-col gap-1">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span className="font-mono text-xs text-[#434655]">
                          {textOf(inv, 'invoiceNumber') !== '-' ? textOf(inv, 'invoiceNumber') : `INV-${inv.id ?? idx}`}
                        </span>
                        <StatusBadge tone={billingTone(status)}>{status}</StatusBadge>
                      </div>
                      <h4 className="font-heading text-sm font-semibold text-[#131B2E]">
                        {textOf(inv, 'buyerName', 'invoiceNumber')}
                      </h4>
                    </div>
                    <div className="flex items-center gap-4">
                      <span className="font-heading text-sm font-bold text-[#131B2E] tabular-nums">
                        ₹{textOf(inv, 'grandTotal', 'totalAmount')}
                      </span>
                      {!isPaid ? (
                        <>
                          <button
                            type="button"
                            disabled={busy || inv.id == null}
                            onClick={() =>
                              inv.id != null &&
                              void runAction('Invoice marked paid.', () =>
                                ext.markVendorGstInvoicePaid(String(inv.id)),
                              )
                            }
                            className="inline-flex h-10 items-center justify-center rounded-lg bg-[#004AC6] px-4 text-xs font-semibold text-white transition-opacity hover:opacity-95 disabled:opacity-50"
                          >
                            Mark Paid
                          </button>
                          <button
                            type="button"
                            disabled={busy || inv.id == null}
                            onClick={() =>
                              inv.id != null &&
                              void runAction('Invoice cancelled.', () =>
                                api.post(`/vendor/gst/invoices/${String(inv.id)}/cancel`, { reason: 'Cancelled by service provider' }),
                              )
                            }
                            className="inline-flex h-10 items-center justify-center rounded-lg border border-[#C3C6D7] bg-white px-3 text-xs font-semibold text-[#131B2E] hover:bg-[#F2F3FF] disabled:opacity-50"
                          >
                            Cancel
                          </button>
                        </>
                      ) : null}
                    </div>
                  </article>
                );
              })
            )}
          </section>
        </div>
      ) : null}

      {!loading && tab === 'amc-plans' ? (
        <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-12">
          <section className="flex flex-col gap-4 rounded-xl border border-[#C3C6D7] bg-[#FAF8FF] p-6 shadow-xs xl:col-span-4">
            <h3 className="font-heading text-sm font-bold text-[#131B2E]">Create AMC Plan</h3>
            <div className="flex flex-col gap-4">
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-[#131B2E]">Plan name</span>
                <input
                  placeholder="e.g., Annual AC Service"
                  className={fieldClass}
                  value={planName}
                  onChange={(e) => setPlanName(e.target.value)}
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-[#131B2E]">Annual price (INR)</span>
                <input
                  type="number"
                  placeholder="3200"
                  className={`${fieldClass} tabular-nums`}
                  value={planPrice}
                  onChange={(e) => setPlanPrice(e.target.value)}
                />
              </label>
              <button
                type="button"
                disabled={busy || !planName.trim()}
                onClick={() =>
                  void runAction('AMC plan published.', async () => {
                    await ext.createProviderAmcPlan({
                      providerId,
                      name: planName.trim(),
                      price: Number(planPrice) || 0,
                    });
                    setPlanName('');
                    setPlanPrice('');
                  })
                }
                className="inline-flex h-10 items-center justify-center rounded-lg bg-[#004AC6] px-4 text-xs font-semibold text-white transition-opacity hover:opacity-95 disabled:opacity-50"
              >
                Add AMC Plan
              </button>
            </div>
          </section>

          <section className="flex flex-col gap-3 xl:col-span-8">
            {amcPlans.length === 0 ? (
              <PortalEmptyState
                icon="event_repeat"
                title="No AMC service plans yet"
                description="Published annual maintenance contracts appear here."
              />
            ) : (
              amcPlans.map((p, idx) => (
                <article
                  key={String(p.id ?? idx)}
                  className="flex items-center justify-between gap-4 rounded-xl border border-[#C3C6D7] bg-[#FAF8FF] p-5 shadow-xs"
                >
                  <h4 className="font-heading text-sm font-semibold text-[#131B2E]">{textOf(p, 'name', 'title')}</h4>
                  <span className="font-heading text-sm font-bold text-[#131B2E] tabular-nums">
                    ₹{textOf(p, 'price')}
                  </span>
                </article>
              ))
            )}
          </section>
        </div>
      ) : null}

      {!loading && tab === 'materials' ? (
        <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-12">
          <section className="flex flex-col gap-4 rounded-xl border border-[#C3C6D7] bg-[#FAF8FF] p-6 shadow-xs xl:col-span-4">
            <h3 className="font-heading text-sm font-bold text-[#131B2E]">Add Service Material</h3>
            <div className="flex flex-col gap-4">
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-[#131B2E]">Part / material name</span>
                <input
                  placeholder="e.g., Brass Angle Valve 15mm"
                  className={fieldClass}
                  value={materialName}
                  onChange={(e) => setMaterialName(e.target.value)}
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-[#131B2E]">Unit cost (INR)</span>
                <input
                  type="number"
                  placeholder="280"
                  className={`${fieldClass} tabular-nums`}
                  value={materialCost}
                  onChange={(e) => setMaterialCost(e.target.value)}
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-[#131B2E]">Unit of measure</span>
                <select className={fieldClass} value={materialUnit} onChange={(e) => setMaterialUnit(e.target.value)}>
                  {['PIECE', 'METER', 'LITRE', 'KG', 'BOX', 'SET'].map((unit) => (
                    <option key={unit} value={unit}>{unit}</option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                disabled={busy || !materialName.trim()}
                onClick={() =>
                  void runAction('Material saved.', async () => {
                    await ext.createProviderMaterial({
                      providerId,
                      itemName: materialName.trim(),
                      unitPrice: Number(materialCost) || 0,
                      unitOfMeasure: materialUnit,
                      active: true,
                    });
                    setMaterialName('');
                    setMaterialCost('');
                  })
                }
                className="inline-flex h-10 items-center justify-center rounded-lg bg-[#004AC6] px-4 text-xs font-semibold text-white transition-opacity hover:opacity-95 disabled:opacity-50"
              >
                Save Part
              </button>
            </div>
          </section>

          <section className="flex flex-col gap-3 xl:col-span-8">
            {materials.length === 0 ? (
              <PortalEmptyState
                icon="inventory_2"
                title="No parts or materials logged"
                description="Add field consumables and replacement parts here."
              />
            ) : (
              materials.map((m, idx) => (
                <article
                  key={String(m.id ?? idx)}
                  className="flex items-center justify-between gap-4 rounded-xl border border-[#C3C6D7] bg-[#FAF8FF] p-5 shadow-xs"
                >
                  <h4 className="font-heading text-sm font-semibold text-[#131B2E]">{textOf(m, 'itemName', 'name')}</h4>
                  <span className="font-heading text-sm font-bold text-[#131B2E] tabular-nums">
                    ₹{textOf(m, 'unitPrice')}
                  </span>
                </article>
              ))
            )}
          </section>
        </div>
      ) : null}

      {!loading && tab === 'work-orders' ? (
        problems.failed.has('work orders') ? (
          <PortalErrorState
            title="Vendor Work Orders unavailable"
            message="This data source could not be loaded or your account lacks permission to read vendor work orders."
            onRetry={() => void loadAll()}
          />
        ) : workOrders.length === 0 ? (
          <PortalEmptyState
            icon="assignment"
            title="No vendor work orders"
            description="Assigned maintenance work orders appear here."
          />
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {workOrders.map((w, idx) => {
              const status = textOf(w, 'status');
              return (
                <article
                  key={String(w.id ?? idx)}
                  className="flex items-center justify-between gap-4 rounded-xl border border-[#C3C6D7] bg-[#FAF8FF] p-5 shadow-xs"
                >
                  <div className="flex flex-col gap-1">
                    <h4 className="font-heading text-sm font-semibold text-[#131B2E]">
                      {textOf(w, 'title', 'workOrderNumber')}
                    </h4>
                    <span className="font-mono text-xs text-[#434655]">{textOf(w, 'workOrderNumber', 'id')}</span>
                  </div>
                  <StatusBadge tone={billingTone(status)}>{status}</StatusBadge>
                </article>
              );
            })}
          </div>
        )
      ) : null}
    </div>
  );
}
