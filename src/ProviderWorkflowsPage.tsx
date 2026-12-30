import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  createServiceProviderApi,
  type ProviderWorkOrderSummary,
  type ServiceProviderRequestSummary,
} from '@manacommunityapp/api-sdk';
import { api } from './lib/api';
import { loadProviderPage } from './lib/providerPaging';
import {
  FeedbackBanner,
  MaterialIcon,
  PaginationBar,
  PortalEmptyState,
  PortalErrorState,
  PortalLoadingSkeleton,
  StatusBadge,
  type StatusTone,
} from './components/PortalUi';

const providerApi = createServiceProviderApi(api);
type View = 'requests' | 'work-orders';
type ProgressDraft = {
  checklistItems: string;
  materialsUsed: string;
  scheduledStart: string;
  scheduledEnd: string;
};

const nextStates: Record<string, string[]> = {
  CREATED: ['SCHEDULED', 'CANCELLED'],
  SCHEDULED: ['EN_ROUTE', 'CANCELLED'],
  EN_ROUTE: ['ARRIVED', 'CANCELLED'],
  ARRIVED: ['IN_PROGRESS', 'CANCELLED'],
  IN_PROGRESS: ['PAUSED', 'COMPLETED', 'CANCELLED'],
  PAUSED: ['IN_PROGRESS', 'CANCELLED'],
};

const fieldClass =
  'h-10 w-full rounded-lg border border-[#C3C6D7] bg-[#FFFFFF] px-3 text-xs text-[#131B2E] placeholder:text-[#64748B] focus:border-[#004AC6] focus:outline-none focus:ring-2 focus:ring-[#004AC6]/20';

function readable(value?: string | null) {
  return value ? value.replaceAll('_', ' ').toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase()) : '—';
}

function dateLabel(value?: string | null) {
  if (!value) return 'Not scheduled';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

function localDateTimeInput(value?: string | null) {
  return value ? value.slice(0, 16) : '';
}

function requestTone(status?: string | null): StatusTone {
  switch (status) {
    case 'ASSIGNED':
      return 'info';
    case 'ACCEPTED':
    case 'IN_PROGRESS':
    case 'COMPLETED':
      return 'success';
    case 'DECLINED':
    case 'CANCELLED':
      return 'error';
    default:
      return 'neutral';
  }
}

function workOrderTone(status?: string | null): StatusTone {
  switch (status) {
    case 'COMPLETED':
      return 'success';
    case 'CANCELLED':
      return 'error';
    case 'IN_PROGRESS':
    case 'ARRIVED':
    case 'EN_ROUTE':
      return 'info';
    case 'SCHEDULED':
    case 'PAUSED':
      return 'warning';
    default:
      return 'neutral';
  }
}

export default function ProviderWorkflowsPage({
  view,
  allowed,
  communityId,
}: {
  view: View;
  allowed: boolean;
  communityId?: number;
}) {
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
    if (!allowed) {
      setLoading(false);
      return;
    }
    const current = ++generation.current;
    setLoading(true);
    setError('');
    try {
      const result = await loadProviderPage(providerApi, view, page, communityId);
      if (!mounted.current || current !== generation.current) return;
      if (page > 0 && page >= result.page.totalPages) {
        setPage(Math.max(0, result.page.totalPages - 1));
        return;
      }
      if (result.view === 'requests') setRequests(result.page.content as ServiceProviderRequestSummary[]);
      else setOrders(result.page.content as ProviderWorkOrderSummary[]);
      setTotalPages(result.page.totalPages);
      setTotalElements(result.page.totalElements);
      setLoadFailed(false);
    } catch (cause) {
      if (mounted.current && current === generation.current) {
        setRequests([]);
        setOrders([]);
        setLoadFailed(true);
        setError(cause instanceof Error ? cause.message : 'Could not load this provider workspace.');
      }
    } finally {
      if (mounted.current && current === generation.current) setLoading(false);
    }
  }, [allowed, communityId, view, page]);

  useEffect(() => {
    mounted.current = true;
    void refresh();
    return () => {
      mounted.current = false;
      ++generation.current;
    };
  }, [refresh]);

  const sortedOrders = useMemo(
    () =>
      [...orders].sort((a, b) =>
        (b.scheduledStart ?? b.createdAt ?? '').localeCompare(a.scheduledStart ?? a.createdAt ?? ''),
      ),
    [orders],
  );

  async function respondToRequest(request: ServiceProviderRequestSummary, decision: 'accept' | 'decline') {
    if (!allowed || loading || loadFailed || mutation.current) return;
    mutation.current = true;
    setBusyId(request.id);
    setError('');
    setNotice('');
    try {
      if (decision === 'accept') await providerApi.acceptRequest(request.id);
      else await providerApi.declineRequest(request.id);
      if (!mounted.current) return;
      setNotice(
        decision === 'accept'
          ? 'The assigned request was accepted.'
          : 'The request was declined and returned to the community queue.',
      );
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not update the assigned request.');
    } finally {
      mutation.current = false;
      if (mounted.current) setBusyId(null);
    }
  }

  async function transition(order: ProviderWorkOrderSummary, status: string) {
    if (!allowed || loading || loadFailed || mutation.current) return;
    mutation.current = true;
    setBusyId(order.id);
    setError('');
    setNotice('');
    try {
      await providerApi.updateWorkOrderStatus(order.id, { status, notes: notes[order.id]?.trim() || undefined });
      if (!mounted.current) return;
      setNotice(`Work order #${order.id} moved to ${readable(status)}.`);
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not update this work order.');
    } finally {
      mutation.current = false;
      if (mounted.current) setBusyId(null);
    }
  }

  async function saveProgress(order: ProviderWorkOrderSummary) {
    if (!allowed || loading || loadFailed || mutation.current) return;
    const draft = progress[order.id] ?? {
      checklistItems: order.checklistItems ?? '',
      materialsUsed: order.materialsUsed ?? '',
      scheduledStart: localDateTimeInput(order.scheduledStart),
      scheduledEnd: localDateTimeInput(order.scheduledEnd),
    };
    if (draft.scheduledStart && draft.scheduledEnd && draft.scheduledEnd <= draft.scheduledStart) {
      setError('Scheduled end must be after scheduled start.');
      return;
    }
    mutation.current = true;
    setBusyId(order.id);
    setError('');
    setNotice('');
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
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save work-order progress.');
    } finally {
      mutation.current = false;
      if (mounted.current) setBusyId(null);
    }
  }

  const title = view === 'requests' ? 'Assigned Requests' : 'Active Work Orders';
  const subtitle =
    view === 'requests'
      ? 'Review incoming requests scoped to your workspace and respond promptly.'
      : 'Update schedules, checklists, and materials before moving jobs to completion.';

  if (!allowed) {
    return (
      <PortalErrorState
        title={title}
        message="Your account is missing the permission required to view this provider workflow."
      />
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h2 className="font-heading text-xl font-bold tracking-tight text-[#131B2E]">{title}</h2>
          <p className="text-xs text-[#434655]">{subtitle}</p>
        </div>
        <button
          type="button"
          disabled={loading || busyId !== null}
          onClick={() => void refresh()}
          className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#C3C6D7] bg-[#FAF8FF] px-4 text-xs font-semibold text-[#131B2E] transition-colors hover:bg-[#F2F3FF] disabled:opacity-50"
        >
          <MaterialIcon name="refresh" className="text-[18px]" />
          <span>{view === 'requests' ? 'Refresh Queue' : 'Refresh Orders'}</span>
        </button>
      </div>

      {error ? (
        <FeedbackBanner variant="error" onDismiss={() => setError('')}>
          {error}
        </FeedbackBanner>
      ) : null}
      {notice ? (
        <FeedbackBanner variant="success" onDismiss={() => setNotice('')}>
          {notice}
        </FeedbackBanner>
      ) : null}

      {loading ? (
        <PortalLoadingSkeleton label={`Loading ${title.toLowerCase()}`} cards={2} />
      ) : loadFailed ? (
        <PortalErrorState
          title={`Unable to load ${view === 'requests' ? 'assigned requests' : 'work orders'}`}
          message={error || 'The request timed out. Please retry loading.'}
          onRetry={() => void refresh()}
        />
      ) : view === 'requests' ? (
        requests.length === 0 ? (
          <PortalEmptyState
            icon="inbox"
            title="No assigned requests right now"
            description="New resident service requests in this workspace will appear here as soon as they are assigned to your profile."
            actions={
              <button
                type="button"
                onClick={() => void refresh()}
                className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#C3C6D7] bg-[#FFFFFF] px-4 text-xs font-semibold text-[#131B2E] hover:bg-[#F2F3FF]"
              >
                <MaterialIcon name="refresh" className="text-[18px]" />
                <span>Check Again</span>
              </button>
            }
          />
        ) : (
          <div className="flex flex-col gap-3">
            {requests.map((request) => {
              const isBusy = busyId === request.id;
              return (
                <article
                  key={request.id}
                  className="flex flex-col gap-4 rounded-xl border border-[#C3C6D7] bg-[#FAF8FF] p-5 shadow-xs sm:p-6"
                >
                  <header className="flex flex-wrap items-start justify-between gap-4">
                    <div className="flex flex-col gap-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusBadge tone={requestTone(request.status)}>{readable(request.status)}</StatusBadge>
                        {request.urgency ? (
                          <StatusBadge
                            dot={false}
                            tone={request.urgency.toUpperCase() === 'URGENT' || request.urgency.toUpperCase() === 'HIGH' ? 'warning' : 'neutral'}
                          >
                            Urgency: {readable(request.urgency)}
                          </StatusBadge>
                        ) : null}
                        <span className="text-xs font-medium text-[#434655]">
                          {request.categoryName || request.domainName || 'Service request'}
                        </span>
                      </div>
                      <h3 className="font-heading text-sm font-semibold text-[#131B2E]">{request.title}</h3>
                    </div>

                    <div className="flex flex-col items-end gap-1">
                      <span className="font-mono text-xs text-[#434655]">REQ-{request.id}</span>
                      <span className="font-heading text-sm font-semibold text-[#131B2E] tabular-nums">
                        {request.estimatedCost == null ? 'Estimate pending' : `Est. ₹${request.estimatedCost}`}
                      </span>
                    </div>
                  </header>

                  {request.description ? (
                    <p className="text-xs leading-relaxed text-[#434655]">{request.description}</p>
                  ) : null}

                  <div className="grid grid-cols-1 gap-3 rounded-lg border border-[#C3C6D7] bg-[#F2F3FF] p-3.5 text-xs sm:grid-cols-3">
                    <div className="flex items-center gap-2">
                      <MaterialIcon name="person" className="shrink-0 text-[18px] text-[#434655]" />
                      <span className="font-medium text-[#131B2E]">
                        {request.requesterName || 'Community resident'}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <MaterialIcon name="location_on" className="shrink-0 text-[18px] text-[#434655]" />
                      <span className="text-[#131B2E]">{request.address || 'Address provided on assignment'}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <MaterialIcon name="calendar_today" className="shrink-0 text-[18px] text-[#434655]" />
                      <span className="text-[#131B2E] tabular-nums">
                        {request.preferredDate || 'Flexible'} · {request.preferredTimeSlot || 'Any time'}
                      </span>
                    </div>
                  </div>

                  {request.status === 'ASSIGNED' ? (
                    <footer className="grid grid-cols-2 gap-3 border-t border-[#C3C6D7] pt-3 sm:flex sm:flex-wrap sm:items-center sm:justify-end">
                      <button
                        type="button"
                        disabled={busyId !== null || loading || loadFailed}
                        onClick={() => void respondToRequest(request, 'decline')}
                        className="inline-flex h-11 items-center justify-center gap-2 rounded-lg border border-[#BA1A1A]/30 bg-[#FFFFFF] px-4 text-xs font-semibold text-[#BA1A1A] transition-colors hover:bg-[#FFDAD6] disabled:cursor-not-allowed disabled:opacity-50 sm:h-10"
                      >
                        <MaterialIcon name="close" className="text-[18px]" />
                        <span>Decline Request</span>
                      </button>
                      <button
                        type="button"
                        disabled={busyId !== null || loading || loadFailed}
                        onClick={() => void respondToRequest(request, 'accept')}
                        className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-[#004AC6] px-4 text-xs font-semibold text-white transition-opacity hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-50 sm:h-10"
                      >
                        <MaterialIcon
                          name={isBusy ? 'progress_activity' : 'check'}
                          className={isBusy ? 'animate-spin text-[18px]' : 'text-[18px]'}
                        />
                        <span>{isBusy ? 'Saving…' : 'Accept Request'}</span>
                      </button>
                    </footer>
                  ) : null}
                </article>
              );
            })}
          </div>
        )
      ) : sortedOrders.length === 0 ? (
        <PortalEmptyState
          icon="assignment"
          title="No active work orders"
          description="Accepted requests convert into work orders and appear here for field scheduling and completion."
        />
      ) : (
        <div className="flex flex-col gap-4">
          {sortedOrders.map((order) => {
            const isTerminal = order.status === 'COMPLETED' || order.status === 'CANCELLED';
            const transitions = nextStates[order.status] ?? [];
            const draft = progress[order.id] ?? {
              checklistItems: order.checklistItems ?? '',
              materialsUsed: order.materialsUsed ?? '',
              scheduledStart: localDateTimeInput(order.scheduledStart),
              scheduledEnd: localDateTimeInput(order.scheduledEnd),
            };
            const hasInvalidRange = Boolean(
              draft.scheduledStart && draft.scheduledEnd && draft.scheduledEnd <= draft.scheduledStart,
            );
            const updateDraft = (field: keyof ProgressDraft, value: string) =>
              setProgress((current) => ({ ...current, [order.id]: { ...draft, [field]: value } }));

            if (isTerminal) {
              return (
                <article
                  key={order.id}
                  className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#C3C6D7] bg-[#FAF8FF] p-5 shadow-xs"
                >
                  <div className="flex flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <StatusBadge tone={workOrderTone(order.status)}>{readable(order.status)}</StatusBadge>
                      <span className="font-mono text-xs text-[#434655]">WO-{order.id}</span>
                      <span className="text-xs text-[#434655]">
                        Ref: <span className="font-mono">REQ-{order.serviceRequestId}</span>
                      </span>
                    </div>
                    <h3 className="font-heading text-sm font-semibold text-[#131B2E]">
                      Work order #{order.id}
                    </h3>
                    <p className="text-xs text-[#434655]">
                      Finished {dateLabel(order.actualEnd)} · Resident sign-off:{' '}
                      {order.residentSignoff ? 'Recorded' : 'Pending'}
                      {order.notes ? ` · Note: ${order.notes}` : ''}
                    </p>
                  </div>
                </article>
              );
            }

            return (
              <article
                key={order.id}
                className="overflow-hidden rounded-xl border border-[#C3C6D7] bg-[#FAF8FF] shadow-xs"
              >
                {/* Top: Operational Summary Strip */}
                <div className="flex flex-col gap-4 border-b border-[#C3C6D7] bg-[#F2F3FF] p-5 sm:p-6">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="flex flex-col gap-1.5">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <StatusBadge tone={workOrderTone(order.status)}>{readable(order.status)}</StatusBadge>
                        <span className="font-mono text-xs text-[#434655]">WO-{order.id}</span>
                        <span className="text-xs text-[#434655]">
                          Ref: <span className="font-mono">REQ-{order.serviceRequestId}</span>
                        </span>
                      </div>
                      <h3 className="font-heading text-sm font-bold text-[#131B2E]">Work order #{order.id}</h3>
                    </div>

                    {transitions.length > 0 ? (
                      <div className="flex flex-wrap items-center gap-2">
                        {transitions.map((status) => {
                          const isCancel = status === 'CANCELLED';
                          const isComplete = status === 'COMPLETED';
                          return (
                            <button
                              key={status}
                              type="button"
                              disabled={busyId !== null || loading || loadFailed}
                              onClick={() => void transition(order, status)}
                              className={
                                isCancel
                                  ? 'inline-flex h-10 items-center gap-1.5 rounded-lg border border-[#BA1A1A]/25 bg-[#FFDAD6] px-3.5 text-xs font-semibold text-[#93000A] transition-colors hover:bg-[#BA1A1A] hover:text-white disabled:opacity-50'
                                  : isComplete
                                    ? 'inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#006247] px-3.5 text-xs font-semibold text-white transition-opacity hover:opacity-95 disabled:opacity-50'
                                    : 'inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#004AC6] px-3.5 text-xs font-semibold text-white transition-opacity hover:opacity-95 disabled:opacity-50'
                              }
                            >
                              <MaterialIcon
                                name={isCancel ? 'cancel' : isComplete ? 'task_alt' : 'arrow_forward'}
                                className="text-[18px]"
                              />
                              <span>{readable(status)}</span>
                            </button>
                          );
                        })}
                      </div>
                    ) : null}
                  </div>

                  <div className="grid grid-cols-2 gap-4 pt-1 text-xs lg:grid-cols-4">
                    <div className="flex flex-col gap-0.5">
                      <span className="font-medium text-[#434655]">Scheduled Window</span>
                      <span className="font-medium text-[#131B2E] tabular-nums">
                        {dateLabel(order.scheduledStart)}
                      </span>
                    </div>
                    <div className="flex flex-col gap-0.5">
                      <span className="font-medium text-[#434655]">Actual Start</span>
                      <span className="font-medium text-[#131B2E] tabular-nums">{dateLabel(order.actualStart)}</span>
                    </div>
                    <div className="flex flex-col gap-0.5">
                      <span className="font-medium text-[#434655]">Actual Finish</span>
                      <span className="text-[#434655] tabular-nums">
                        {order.actualEnd ? dateLabel(order.actualEnd) : 'Not finished yet'}
                      </span>
                    </div>
                    <div className="flex flex-col gap-0.5">
                      <span className="font-medium text-[#434655]">Resident Sign-Off</span>
                      <span className={order.residentSignoff ? 'font-medium text-[#006247]' : 'font-medium text-[#855300]'}>
                        {order.residentSignoff ? 'Recorded' : 'Pending'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Bottom: Editable Job Details Form */}
                <div className="flex flex-col gap-5 p-5 sm:p-6">
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <label className="flex flex-col gap-1.5">
                      <span className="text-xs font-medium text-[#131B2E]">Scheduled start</span>
                      <input
                        aria-label={`Work order ${order.id} scheduled start`}
                        type="datetime-local"
                        className={`${fieldClass} tabular-nums`}
                        value={draft.scheduledStart}
                        onChange={(event) => updateDraft('scheduledStart', event.target.value)}
                      />
                    </label>

                    <label className="flex flex-col gap-1.5">
                      <span className="text-xs font-medium text-[#131B2E]">Scheduled end</span>
                      <input
                        aria-label={`Work order ${order.id} scheduled end`}
                        type="datetime-local"
                        aria-invalid={hasInvalidRange ? 'true' : undefined}
                        className={
                          hasInvalidRange
                            ? 'h-10 w-full rounded-lg border border-[#BA1A1A] bg-[#FFFFFF] px-3 text-xs text-[#131B2E] tabular-nums focus:border-[#BA1A1A] focus:outline-none focus:ring-2 focus:ring-[#BA1A1A]/20'
                            : `${fieldClass} tabular-nums`
                        }
                        value={draft.scheduledEnd}
                        onChange={(event) => updateDraft('scheduledEnd', event.target.value)}
                      />
                      {hasInvalidRange ? (
                        <span role="alert" className="text-xs font-medium text-[#BA1A1A]">
                          Scheduled end time must be after the scheduled start time.
                        </span>
                      ) : null}
                    </label>
                  </div>

                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <label className="flex flex-col gap-1.5">
                      <span className="text-xs font-medium text-[#131B2E]">Checklist items</span>
                      <input
                        aria-label={`Work order ${order.id} checklist items`}
                        className={fieldClass}
                        value={draft.checklistItems}
                        onChange={(event) => updateDraft('checklistItems', event.target.value)}
                        placeholder="Checklist or tasks"
                      />
                    </label>

                    <label className="flex flex-col gap-1.5">
                      <span className="text-xs font-medium text-[#131B2E]">Materials used</span>
                      <input
                        aria-label={`Work order ${order.id} materials used`}
                        className={fieldClass}
                        value={draft.materialsUsed}
                        onChange={(event) => updateDraft('materialsUsed', event.target.value)}
                        placeholder="Materials or parts"
                      />
                    </label>
                  </div>

                  <label className="flex flex-col gap-1.5">
                    <span className="text-xs font-medium text-[#131B2E]">Progress note (optional)</span>
                    <input
                      aria-label={`Work order ${order.id} update note`}
                      className={fieldClass}
                      placeholder="Add field notes for status updates..."
                      value={notes[order.id] ?? ''}
                      onChange={(event) => setNotes((previous) => ({ ...previous, [order.id]: event.target.value }))}
                    />
                  </label>

                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#C3C6D7] pt-3">
                    <span className="text-xs text-[#434655]">
                      {hasInvalidRange
                        ? 'Fix validation errors before saving schedule changes.'
                        : order.notes
                          ? `Last note: ${order.notes}`
                          : 'Save schedule, checklist, and material updates anytime.'}
                    </span>
                    <button
                      type="button"
                      disabled={busyId !== null || loading || loadFailed || hasInvalidRange}
                      onClick={() => void saveProgress(order)}
                      className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[#004AC6] px-5 text-xs font-semibold text-white transition-opacity hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <MaterialIcon name="save" className="text-[18px]" />
                      <span>{busyId === order.id ? 'Saving…' : 'Save Progress Details'}</span>
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {!loading && !loadFailed ? (
        <PaginationBar
          page={page}
          totalPages={totalPages}
          totalElements={totalElements}
          visibleCount={view === 'requests' ? requests.length : sortedOrders.length}
          itemLabel={view === 'requests' ? 'requests' : 'work orders'}
          disabled={busyId !== null}
          onPrev={() => setPage((current) => Math.max(0, current - 1))}
          onNext={() => setPage((current) => current + 1)}
        />
      ) : null}
    </div>
  );
}
