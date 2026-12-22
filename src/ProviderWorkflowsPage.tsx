import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createServiceProviderApi, type ProviderWorkOrderSummary, type ServiceProviderRequestSummary } from '@manacommunityapp/api-sdk';
import { Badge, Button, Card, CardContent, Input, PageHeader, Spinner } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';
import { loadProviderPage } from './lib/providerPaging';

const providerApi = createServiceProviderApi(api);
type View = 'requests' | 'work-orders';
type ProgressDraft = { checklistItems: string; materialsUsed: string; scheduledStart: string; scheduledEnd: string };
const nextStates: Record<string, string[]> = {
  CREATED: ['SCHEDULED', 'CANCELLED'],
  SCHEDULED: ['EN_ROUTE', 'CANCELLED'],
  EN_ROUTE: ['ARRIVED', 'CANCELLED'],
  ARRIVED: ['IN_PROGRESS', 'CANCELLED'],
  IN_PROGRESS: ['PAUSED', 'COMPLETED', 'CANCELLED'],
  PAUSED: ['IN_PROGRESS', 'CANCELLED'],
};

function readable(value?: string | null) { return value ? value.replaceAll('_', ' ').toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase()) : '—'; }
function dateLabel(value?: string | null) {
  if (!value) return 'Not scheduled';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}
function localDateTimeInput(value?: string | null) { return value ? value.slice(0, 16) : ''; }

export default function ProviderWorkflowsPage({ view, allowed, communityId }: { view: View; allowed: boolean; communityId?: number }) {
  const [requests, setRequests] = useState<ServiceProviderRequestSummary[]>([]);
  const [orders, setOrders] = useState<ProviderWorkOrderSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [notes, setNotes] = useState<Record<number, string>>({});
  const [progress, setProgress] = useState<Record<number, ProgressDraft>>({});
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [totalElements, setTotalElements] = useState(0);
  const [loadFailed, setLoadFailed] = useState(false);
  const generation = useRef(0);
  const mounted = useRef(false);
  const mutation = useRef(false);

  const refresh = useCallback(async () => {
    if (!mounted.current) return;
    if (!allowed) { setLoading(false); return; }
    const current = ++generation.current;
    setLoading(true); setError('');
    try {
      const result = await loadProviderPage(providerApi, view, page, communityId);
      if (!mounted.current || current !== generation.current) return;
      if (page > 0 && page >= result.page.totalPages) { setPage(Math.max(0, result.page.totalPages - 1)); return; }
      if (result.view === 'requests') setRequests(result.page.content as ServiceProviderRequestSummary[]);
      else setOrders(result.page.content as ProviderWorkOrderSummary[]);
      setTotalPages(result.page.totalPages); setTotalElements(result.page.totalElements); setLoadFailed(false);
    } catch (cause) { if (mounted.current && current === generation.current) { setRequests([]); setOrders([]); setLoadFailed(true); setError(cause instanceof Error ? cause.message : 'Could not load this provider workspace.'); } }
    finally { if (mounted.current && current === generation.current) setLoading(false); }
  }, [allowed, communityId, view, page]);

  useEffect(() => { mounted.current = true; void refresh(); return () => { mounted.current = false; ++generation.current; }; }, [refresh]);

  const sortedOrders = useMemo(() => [...orders].sort((a, b) => (b.scheduledStart ?? b.createdAt ?? '').localeCompare(a.scheduledStart ?? a.createdAt ?? '')), [orders]);

  async function respondToRequest(request: ServiceProviderRequestSummary, decision: 'accept' | 'decline') {
    if (!allowed || loading || loadFailed || mutation.current) return;
    mutation.current = true;
    setBusyId(request.id); setError(''); setNotice('');
    try {
      if (decision === 'accept') await providerApi.acceptRequest(request.id);
      else await providerApi.declineRequest(request.id);
      if (!mounted.current) return;
      setNotice(decision === 'accept' ? 'The assigned request was accepted.' : 'The request was declined and returned to the community queue.');
      await refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not update the assigned request.'); }
    finally { mutation.current = false; if (mounted.current) setBusyId(null); }
  }

  async function transition(order: ProviderWorkOrderSummary, status: string) {
    if (!allowed || loading || loadFailed || mutation.current) return;
    mutation.current = true;
    setBusyId(order.id); setError(''); setNotice('');
    try {
      await providerApi.updateWorkOrderStatus(order.id, { status, notes: notes[order.id]?.trim() || undefined });
      if (!mounted.current) return;
      setNotice(`Work order #${order.id} moved to ${readable(status)}.`);
      await refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not update this work order.'); }
    finally { mutation.current = false; if (mounted.current) setBusyId(null); }
  }

  async function saveProgress(order: ProviderWorkOrderSummary) {
    if (!allowed || loading || loadFailed || mutation.current) return;
    const draft = progress[order.id] ?? {
      checklistItems: order.checklistItems ?? '',
      materialsUsed: order.materialsUsed ?? '',
      scheduledStart: localDateTimeInput(order.scheduledStart),
      scheduledEnd: localDateTimeInput(order.scheduledEnd),
    };
    if (draft.scheduledStart && draft.scheduledEnd && draft.scheduledEnd <= draft.scheduledStart) { setError('Scheduled end must be after scheduled start.'); return; }
    mutation.current = true;
    setBusyId(order.id); setError(''); setNotice('');
    try {
      await providerApi.updateWorkOrderProgress(order.id, {
        checklistItems: draft.checklistItems,
        materialsUsed: draft.materialsUsed,
        scheduledStart: draft.scheduledStart || undefined,
        scheduledEnd: draft.scheduledEnd || undefined,
      });
      if (!mounted.current) return;
      setNotice(`Progress details for work order #${order.id} were saved.`);
      await refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not save work-order progress.'); }
    finally { mutation.current = false; if (mounted.current) setBusyId(null); }
  }

  const title = view === 'requests' ? 'Assigned service requests' : 'Work orders';
  if (!allowed) return <Card><CardContent className="p-6"><PageHeader title={title} description="Your account is missing the permission required to view this provider workflow." /></CardContent></Card>;

  return <div className="space-y-5">
    <PageHeader title={title} description={view === 'requests' ? 'Review requests assigned to your provider account.' : 'Update field progress using the backend work-order transition rules.'} actions={<Button variant="outline" disabled={loading || busyId !== null} onClick={() => void refresh()}>Refresh</Button>} />
    {error ? <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p> : null}
    {notice ? <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p> : null}

    {loading ? <Spinner label={`Loading ${title.toLowerCase()}`} /> : loadFailed ? <Card><CardContent className="p-6">This list could not be loaded. Use Refresh to try again.</CardContent></Card> : view === 'requests' ? requests.length === 0 ? <Card><CardContent className="p-8 text-center text-sm text-slate-500">No requests are currently assigned to your provider account.</CardContent></Card> : <div className="space-y-3">{requests.map((request) => <Card key={request.id}><CardContent className="space-y-3 p-5">
      <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="font-semibold">{request.title}</h2><p className="text-sm text-slate-600">{request.categoryName || request.domainName || 'Service request'} · {request.requesterName || 'Community resident'}</p></div><Badge variant={request.status === 'ASSIGNED' ? 'warning' : request.status === 'IN_PROGRESS' ? 'success' : 'default'}>{readable(request.status)}</Badge></div>
      {request.description ? <p className="text-sm text-slate-700">{request.description}</p> : null}
      <div className="grid gap-2 text-sm text-slate-600 sm:grid-cols-3"><p>Preferred: {request.preferredDate || 'Flexible'} · {request.preferredTimeSlot || 'Any time'}</p><p>Urgency: {readable(request.urgency)}</p><p>Estimate: {request.estimatedCost == null ? 'Not set' : `₹${request.estimatedCost}`}</p></div>
      {request.address ? <p className="text-sm text-slate-600">Service address: {request.address}</p> : null}
      {request.status === 'ASSIGNED' ? <div className="flex gap-2"><Button disabled={busyId !== null || loading || loadFailed} onClick={() => void respondToRequest(request, 'accept')}>{busyId === request.id ? 'Saving…' : 'Accept request'}</Button><Button variant="outline" disabled={busyId !== null || loading || loadFailed} onClick={() => void respondToRequest(request, 'decline')}>Decline assignment</Button></div> : null}
    </CardContent></Card>)}</div> : sortedOrders.length === 0 ? <Card><CardContent className="p-8 text-center text-sm text-slate-500">No work orders are assigned to your provider account.</CardContent></Card> : <div className="space-y-3">{sortedOrders.map((order) => <Card key={order.id}><CardContent className="space-y-3 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-semibold">Work order #{order.id}</h2><p className="text-sm text-slate-600">Service request #{order.serviceRequestId} · {dateLabel(order.scheduledStart)}</p></div><Badge variant={order.status === 'COMPLETED' ? 'success' : order.status === 'CANCELLED' ? 'danger' : 'warning'}>{readable(order.status)}</Badge></div>
      <div className="grid gap-2 text-xs text-slate-500 sm:grid-cols-3"><p>Started: {dateLabel(order.actualStart)}</p><p>Finished: {dateLabel(order.actualEnd)}</p><p>Resident sign-off: {order.residentSignoff ? 'Recorded' : 'Pending'}</p></div>
      {order.notes ? <p className="text-sm text-slate-600">{order.notes}</p> : null}
      {order.status !== 'COMPLETED' && order.status !== 'CANCELLED' ? (() => {
        const draft = progress[order.id] ?? {
          checklistItems: order.checklistItems ?? '',
          materialsUsed: order.materialsUsed ?? '',
          scheduledStart: localDateTimeInput(order.scheduledStart),
          scheduledEnd: localDateTimeInput(order.scheduledEnd),
        };
        const updateDraft = (field: keyof ProgressDraft, value: string) => setProgress((current) => ({ ...current, [order.id]: { ...draft, [field]: value } }));
        return <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
          <h3 className="text-sm font-semibold">Schedule and job details</h3>
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="space-y-1 text-xs text-slate-600">Scheduled start<Input aria-label={`Work order ${order.id} scheduled start`} type="datetime-local" value={draft.scheduledStart} onChange={(event) => updateDraft('scheduledStart', event.target.value)} /></label>
            <label className="space-y-1 text-xs text-slate-600">Scheduled end<Input aria-label={`Work order ${order.id} scheduled end`} type="datetime-local" value={draft.scheduledEnd} onChange={(event) => updateDraft('scheduledEnd', event.target.value)} /></label>
            <label className="space-y-1 text-xs text-slate-600">Checklist items<Input aria-label={`Work order ${order.id} checklist items`} value={draft.checklistItems} onChange={(event) => updateDraft('checklistItems', event.target.value)} placeholder="Checklist or tasks" /></label>
            <label className="space-y-1 text-xs text-slate-600">Materials used<Input aria-label={`Work order ${order.id} materials used`} value={draft.materialsUsed} onChange={(event) => updateDraft('materialsUsed', event.target.value)} placeholder="Materials or parts" /></label>
          </div>
          <Button size="sm" variant="outline" disabled={busyId !== null || loading || loadFailed} onClick={() => void saveProgress(order)}>{busyId === order.id ? 'Saving…' : 'Save progress details'}</Button>
          {!loading && !loadFailed ? <nav aria-label="Provider list pages" className="flex flex-wrap items-center justify-between gap-3">
      <Button variant="outline" disabled={busyId !== null || page === 0} onClick={() => setPage((current) => Math.max(0, current - 1))}>Previous</Button>
      <span className="text-sm text-slate-600">{totalElements} records · Page {totalPages ? page + 1 : 0} of {totalPages}</span>
      <Button variant="outline" disabled={busyId !== null || page + 1 >= totalPages} onClick={() => setPage((current) => current + 1)}>Next</Button>
    </nav> : null}
  </div>;
      })() : null}
      {(nextStates[order.status] ?? []).length ? <div className="space-y-2"><Input aria-label={`Work order ${order.id} update note`} placeholder="Progress note (optional)" value={notes[order.id] ?? ''} onChange={(event) => setNotes((previous) => ({ ...previous, [order.id]: event.target.value }))} /><div className="flex flex-wrap gap-2">{nextStates[order.status].map((status) => <Button key={status} size="sm" variant={status === 'CANCELLED' ? 'outline' : 'primary'} disabled={busyId !== null || loading || loadFailed} onClick={() => void transition(order, status)}>{readable(status)}</Button>)}</div></div> : <p className="text-sm text-slate-500">No further provider status transitions are available.</p>}
    </CardContent></Card>)}</div>}
    {!loading && !loadFailed ? <nav aria-label="Provider list pages" className="flex flex-wrap items-center justify-between gap-3">
      <Button variant="outline" disabled={busyId !== null || page === 0} onClick={() => setPage((current) => Math.max(0, current - 1))}>Previous</Button>
      <span className="text-sm text-slate-600">{totalElements} records · Page {totalPages ? page + 1 : 0} of {totalPages}</span>
      <Button variant="outline" disabled={busyId !== null || page + 1 >= totalPages} onClick={() => setPage((current) => current + 1)}>Next</Button>
    </nav> : null}
  </div>;
}
