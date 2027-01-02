import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { api } from './lib/api';
import { findLoadProblems, NO_PROBLEMS, type LoadProblems } from './lib/loadProblems';
import { LoadProblemsBanner } from './lib/LoadProblemsBanner';
import {
  FeedbackBanner,
  MaterialIcon,
  PortalEmptyState,
  PortalLoadingSkeleton,
  SectionTabs,
  StatusBadge,
  type StatusTone,
} from './components/PortalUi';

export type ProviderExtTab = 'interiors' | 'insta-help' | 'requirements';
type AnyRec = Record<string, unknown>;

const fieldClass =
  'h-10 w-full rounded-lg border border-[#C3C6D7] bg-[#FFFFFF] px-3 text-xs text-[#131B2E] placeholder:text-[#64748B] focus:border-[#004AC6] focus:outline-none focus:ring-2 focus:ring-[#004AC6]/20';

function asList(value: unknown): AnyRec[] {
  if (Array.isArray(value)) return value as AnyRec[];
  if (value && typeof value === 'object') {
    const obj = value as { data?: unknown; content?: unknown };
    if (Array.isArray(obj.data)) return obj.data as AnyRec[];
    if (Array.isArray(obj.content)) return obj.content as AnyRec[];
  }
  return [];
}

function textOf(row: AnyRec, ...keys: string[]): string {
  for (const key of keys) {
    const v = row[key];
    if (v !== undefined && v !== null && String(v).trim() !== '') return String(v);
  }
  return '—';
}

function statusTone(status: string): StatusTone {
  const upper = status.toUpperCase();
  if (upper.includes('APPROV') || upper.includes('COMPLET') || upper.includes('CONFIRM') || upper.includes('PAID')) {
    return 'success';
  }
  if (upper.includes('PROGRESS') || upper.includes('PROPOSAL') || upper.includes('SENT')) {
    return 'info';
  }
  if (upper.includes('CANCEL') || upper.includes('REJECT') || upper.includes('DECLIN')) {
    return 'error';
  }
  if (upper.includes('PEND') || upper.includes('ASSIGN') || upper.includes('NEW')) {
    return 'warning';
  }
  return 'neutral';
}

export default function ProviderInteriorsInstaHelpPage({
  initialTab = 'interiors',
  hasProviderProfile = true,
  providerId,
  communityId,
}: {
  initialTab?: ProviderExtTab;
  hasProviderProfile?: boolean;
  providerId?: number | string;
  communityId?: number | null;
}) {
  const [tab, setTab] = useState<ProviderExtTab>(initialTab);
  const [leads, setLeads] = useState<AnyRec[]>([]);
  const [siteVisits, setSiteVisits] = useState<AnyRec[]>([]);
  const [credentials, setCredentials] = useState<AnyRec[]>([]);
  const [instaBookings, setInstaBookings] = useState<AnyRec[]>([]);
  const [requirements, setRequirements] = useState<AnyRec[]>([]);

  const [credType, setCredType] = useState('');
  const [credNumber, setCredNumber] = useState('');
  const [credLevel, setCredLevel] = useState('CERTIFIED');
  const [credFile, setCredFile] = useState<File | null>(null);
  const [quoteProjectId, setQuoteProjectId] = useState<string | null>(null);
  const [quoteAmount, setQuoteAmount] = useState('');
  const [quoteDays, setQuoteDays] = useState('30');
  const [quoteNotes, setQuoteNotes] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ variant: 'success' | 'error'; text: string } | null>(null);
  const [problems, setProblems] = useState<LoadProblems>(NO_PROBLEMS);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    const [ihRes, rqRes, ...providerRes] = await Promise.allSettled([
      api.get<unknown>('/v1/insta-help/bookings/my'),
      api.get<unknown>('/v1/home-services/requirements'),
      ...(hasProviderProfile
        ? [
            api.get<unknown>('/service-platform/interiors/providers/me/leads'),
            api.get<unknown>('/service-platform/interiors/providers/me/site-visits'),
            api.get<unknown>('/service-platform/interiors/providers/me/credentials'),
          ]
        : []),
    ]);
    if (ihRes.status === 'fulfilled') setInstaBookings(asList(ihRes.value));
    if (rqRes.status === 'fulfilled') setRequirements(asList(rqRes.value));
    if (hasProviderProfile) {
      const [lRes, svRes, crRes] = providerRes;
      if (lRes?.status === 'fulfilled') setLeads(asList(lRes.value));
      if (svRes?.status === 'fulfilled') setSiteVisits(asList(svRes.value));
      if (crRes?.status === 'fulfilled') setCredentials(asList(crRes.value));
      setProblems(
        findLoadProblems(
          ['Insta-Help bookings', 'open requirements', 'interior leads', 'site visits', 'credentials'],
          [ihRes, rqRes, lRes, svRes, crRes],
        ),
      );
    } else {
      setLeads([]);
      setSiteVisits([]);
      setCredentials([]);
      setProblems(findLoadProblems(['Insta-Help bookings', 'open requirements'], [ihRes, rqRes]));
    }
    setLoading(false);
  }, [hasProviderProfile]);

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
    } catch (cause) {
      setNotice({ variant: 'error', text: cause instanceof Error ? cause.message : 'Action failed. Please try again.' });
    } finally {
      setBusy(false);
    }
  }

  async function addCredential(event: FormEvent) {
    event.preventDefault();
    if (!credType.trim() || !credNumber.trim() || !credFile || providerId == null || communityId == null) return;
    const form = event.currentTarget as HTMLFormElement;
    await runAction('Credential submitted for review.', async () => {
      // The reviewer needs the document itself, stored against this provider's own profile.
      const formData = new FormData();
      formData.append('file', credFile);
      formData.append('request', new Blob(
        [JSON.stringify({ module: 'INTERIORS', moduleId: String(providerId), communityId, subContext: 'credential' })],
        { type: 'application/json' },
      ));
      const evidence = await api.request<{ id: string }>('POST', '/media/upload', { formData });
      await api.post('/service-platform/interiors/providers/me/credentials', {
        credentialType: credType.trim(),
        credentialLevel: credLevel,
        credentialNumber: credNumber.trim(),
        evidenceMediaId: evidence.id,
      });
      setCredType('');
      setCredNumber('');
      setCredFile(null);
      form.reset();
    });
  }

  const isDispatchOnly = tab === 'insta-help';

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h2 className="font-heading text-xl font-bold tracking-tight text-[#131B2E]">
            {isDispatchOnly ? 'Assigned On-Demand Jobs' : 'Leads & Field Pipelines'}
          </h2>
          <p className="text-xs text-[#434655]">
            {isDispatchOnly
              ? 'Start or complete assigned Insta-Help dispatches and monitor open requirements.'
              : 'Track interior project inquiries, scheduled site visits, studio credentials, and instant dispatch jobs.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadAll()}
          disabled={loading || busy}
          className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#C3C6D7] bg-[#FAF8FF] px-4 text-xs font-semibold text-[#131B2E] transition-colors hover:bg-[#F2F3FF] disabled:opacity-50"
        >
          <MaterialIcon name="refresh" className="text-[18px]" />
          <span>{isDispatchOnly ? 'Refresh Dispatch' : 'Refresh'}</span>
        </button>
      </div>

      {notice ? (
        <FeedbackBanner variant={notice.variant} onDismiss={() => setNotice(null)}>
          {notice.text}
        </FeedbackBanner>
      ) : null}

      <LoadProblemsBanner problems={problems} onRetry={() => void loadAll()} />

      {/* 4 Summary Count Cards */}
      <section aria-label="Pipeline counts" className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <article className="flex flex-col justify-between gap-2 rounded-xl border border-[#C3C6D7] bg-[#FAF8FF] p-5 shadow-xs">
          <span className="text-xs font-medium text-[#434655]">Interior Leads</span>
          <span className="font-heading text-base font-bold text-[#131B2E] tabular-nums">
            {loading ? '…' : String(leads.length)}
          </span>
        </article>
        <article className="flex flex-col justify-between gap-2 rounded-xl border border-[#C3C6D7] bg-[#FAF8FF] p-5 shadow-xs">
          <span className="text-xs font-medium text-[#434655]">Site Visits</span>
          <span className="font-heading text-base font-bold text-[#131B2E] tabular-nums">
            {loading ? '…' : String(siteVisits.length)}
          </span>
        </article>
        <article className="flex flex-col justify-between gap-2 rounded-xl border border-[#C3C6D7] bg-[#FAF8FF] p-5 shadow-xs">
          <span className="text-xs font-medium text-[#434655]">Insta-Help Jobs</span>
          <span className="font-heading text-base font-bold text-[#131B2E] tabular-nums">
            {loading ? '…' : String(instaBookings.length)}
          </span>
        </article>
        <article className="flex flex-col justify-between gap-2 rounded-xl border border-[#C3C6D7] bg-[#FAF8FF] p-5 shadow-xs">
          <span className="text-xs font-medium text-[#434655]">Open Requirements</span>
          <span className="font-heading text-base font-bold text-[#131B2E] tabular-nums">
            {loading ? '…' : String(requirements.length)}
          </span>
        </article>
      </section>

      <SectionTabs
        label="Interiors and Insta-Help sections"
        activeTab={tab}
        onChange={setTab}
        tabs={[
          { id: 'interiors', label: 'Interiors', count: leads.length + siteVisits.length },
          { id: 'insta-help', label: 'Insta-Help Dispatch', count: instaBookings.length },
          { id: 'requirements', label: 'Open Requirements', count: requirements.length },
        ]}
      />

      {loading ? <PortalLoadingSkeleton label="Loading leads and bookings" cards={2} /> : null}

      {!loading && tab === 'interiors' ? (
        !hasProviderProfile ? (
          <PortalEmptyState
            icon="architecture"
            title="Provider registration required"
            description="Register your service provider profile in Services to receive interior leads, manage site visits, and submit credentials."
          />
        ) : (
          <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-12">
            {/* Left 7 cols: Project Leads & Site Visits */}
            <div className="flex flex-col gap-6 xl:col-span-7">
              <section className="flex flex-col gap-4 rounded-xl border border-[#C3C6D7] bg-[#FAF8FF] p-6 shadow-xs">
                <div className="flex items-center justify-between border-b border-[#C3C6D7] pb-3">
                  <h3 className="font-heading text-sm font-bold text-[#131B2E]">Project Leads</h3>
                  <span className="text-xs text-[#434655] tabular-nums">{leads.length} total</span>
                </div>

                {leads.length === 0 ? (
                  <p className="py-4 text-center text-xs text-[#434655]">
                    No interior leads yet. Homeowner project inquiries routed to your studio appear here.
                  </p>
                ) : (
                  <div className="flex flex-col gap-3">
                    {leads.map((lead, idx) => {
                      const status = textOf(lead, 'status');
                      const leadId = lead.id != null ? String(lead.id) : null;
                      return (
                        <article
                          key={String(lead.id ?? idx)}
                          className="space-y-3 rounded-lg border border-[#C3C6D7] bg-[#F2F3FF] p-4"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="flex flex-col gap-1">
                              <h4 className="font-heading text-sm font-semibold text-[#131B2E]">
                                {textOf(lead, 'title', 'projectName', 'homeownerName')}
                              </h4>
                              <p className="text-xs text-[#434655]">
                                {textOf(lead, 'propertyType', 'scope', 'budget')}
                              </p>
                            </div>
                            <div className="flex items-center gap-2">
                              <StatusBadge tone={statusTone(status)}>{status}</StatusBadge>
                              {leadId ? (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => {
                                    setQuoteProjectId(quoteProjectId === leadId ? null : leadId);
                                    setQuoteAmount('');
                                    setQuoteDays('30');
                                    setQuoteNotes('');
                                  }}
                                  className="rounded-md border border-[#C3C6D7] bg-white px-2.5 py-1 text-xs font-semibold text-[#131B2E] hover:bg-[#FAF8FF] disabled:opacity-50"
                                >
                                  {quoteProjectId === leadId ? 'Close quote' : 'Submit quote'}
                                </button>
                              ) : null}
                            </div>
                          </div>
                          {quoteProjectId === leadId ? (
                            <form
                              className="grid gap-2 border-t border-[#C3C6D7] pt-3 sm:grid-cols-3"
                              onSubmit={(e) => {
                                e.preventDefault();
                                if (!(Number(quoteAmount) >= 1) || !(Number(quoteDays) >= 1)) return;
                                void runAction('Quote submitted.', async () => {
                                  await api.post(`/service-platform/interiors/projects/${leadId}/quotes`, {
                                    quotedAmount: Number(quoteAmount),
                                    estimatedDurationDays: Number(quoteDays),
                                    notes: quoteNotes.trim() || undefined,
                                  });
                                  setQuoteProjectId(null);
                                });
                              }}
                            >
                              <input type="number" min={1} step="0.01" required placeholder="Amount (INR)" className={fieldClass} value={quoteAmount} onChange={(e) => setQuoteAmount(e.target.value)} />
                              <input type="number" min={1} required placeholder="Duration (days)" className={fieldClass} value={quoteDays} onChange={(e) => setQuoteDays(e.target.value)} />
                              <div className="flex gap-2">
                                <input placeholder="Quote notes" maxLength={500} className={fieldClass} value={quoteNotes} onChange={(e) => setQuoteNotes(e.target.value)} />
                                <button type="submit" disabled={busy} className="shrink-0 rounded-lg bg-[#004AC6] px-3 text-xs font-semibold text-white disabled:opacity-50">Send</button>
                              </div>
                            </form>
                          ) : null}
                        </article>
                      );
                    })}
                  </div>
                )}
              </section>

              <section className="flex flex-col gap-4 rounded-xl border border-[#C3C6D7] bg-[#FAF8FF] p-6 shadow-xs">
                <div className="flex items-center justify-between border-b border-[#C3C6D7] pb-3">
                  <h3 className="font-heading text-sm font-bold text-[#131B2E]">Site Visits</h3>
                  <span className="text-xs text-[#434655] tabular-nums">{siteVisits.length} scheduled</span>
                </div>

                {siteVisits.length === 0 ? (
                  <p className="py-4 text-center text-xs text-[#434655]">
                    No scheduled site visits. Upcoming apartment inspections and consultations appear here.
                  </p>
                ) : (
                  <div className="flex flex-col gap-3">
                    {siteVisits.map((visit, idx) => {
                      const status = textOf(visit, 'status');
                      const doneVisit = status === 'COMPLETED' || status === 'CANCELLED';
                      return (
                        <article
                          key={String(visit.id ?? idx)}
                          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#C3C6D7] bg-[#F2F3FF] p-4"
                        >
                          <div className="flex flex-col gap-1">
                            <h4 className="font-heading text-xs font-semibold text-[#131B2E]">
                              {textOf(visit, 'projectTitle', 'flatNo', 'location', 'timeSlot')}
                            </h4>
                            <p className="text-xs text-[#434655] tabular-nums">
                              {textOf(visit, 'scheduledDate', 'scheduledAt', 'visitDate')}
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <StatusBadge tone={statusTone(status)}>{status}</StatusBadge>
                            {visit.id != null && visit.projectId != null && !doneVisit ? (
                              <>
                                {status !== 'CONFIRMED' ? (
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => void runAction('Site visit confirmed.', () => api.patch(`/service-platform/interiors/projects/${String(visit.projectId)}/site-visits/${String(visit.id)}`, { status: 'CONFIRMED' }))}
                                    className="rounded-md border border-[#C3C6D7] bg-white px-2.5 py-1 text-xs font-semibold text-[#131B2E] hover:bg-[#FAF8FF] disabled:opacity-50"
                                  >
                                    Confirm
                                  </button>
                                ) : null}
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void runAction('Site visit completed.', () => api.patch(`/service-platform/interiors/projects/${String(visit.projectId)}/site-visits/${String(visit.id)}`, { status: 'COMPLETED' }))}
                                  className="rounded-md bg-[#004AC6] px-2.5 py-1 text-xs font-semibold text-white disabled:opacity-50"
                                >
                                  Complete
                                </button>
                              </>
                            ) : null}
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>

            {/* Right 5 cols: Studio Credentials + Submit Form */}
            <section className="flex flex-col gap-5 rounded-xl border border-[#C3C6D7] bg-[#FAF8FF] p-6 shadow-xs xl:col-span-5">
              <div className="border-b border-[#C3C6D7] pb-3">
                <h3 className="font-heading text-sm font-bold text-[#131B2E]">
                  Studio Credentials ({credentials.length})
                </h3>
                <p className="text-xs text-[#434655]">
                  Submitted licenses and registration documents for interior work.
                </p>
              </div>

              {credentials.length > 0 ? (
                <div className="flex flex-col gap-2.5">
                  {credentials.map((c, idx) => {
                    const status = textOf(c, 'status') === '—' ? 'Pending' : textOf(c, 'status');
                    return (
                      <div
                        key={String(c.id ?? idx)}
                        className="flex items-center justify-between gap-3 rounded-lg border border-[#C3C6D7] bg-[#F2F3FF] p-3.5"
                      >
                        <div className="flex min-w-0 flex-col gap-0.5">
                          <span className="truncate text-xs font-semibold text-[#131B2E]">
                            {textOf(c, 'credentialType', 'type')}
                          </span>
                          <span className="truncate font-mono text-xs text-[#434655]">
                            {textOf(c, 'documentNumber', 'reference')}
                          </span>
                        </div>
                        <StatusBadge tone={statusTone(status)}>{status}</StatusBadge>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-[#434655]">No credentials submitted yet.</p>
              )}

              <form
                className="flex flex-col gap-4 border-t border-[#C3C6D7] pt-4"
                onSubmit={(e) => void addCredential(e)}
              >
                <h4 className="font-heading text-xs font-semibold text-[#131B2E]">Submit New Credential</h4>

                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-medium text-[#131B2E]">Credential type</span>
                  <input
                    required
                    placeholder="e.g., GST, RERA, ISO"
                    className={fieldClass}
                    value={credType}
                    onChange={(e) => setCredType(e.target.value)}
                  />
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-medium text-[#131B2E]">Document / license number</span>
                  <input
                    required
                    placeholder="e.g., 29AABCK1234F1Z5"
                    className={`${fieldClass} font-mono`}
                    value={credNumber}
                    onChange={(e) => setCredNumber(e.target.value)}
                  />
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-medium text-[#131B2E]">Level</span>
                  <select className={fieldClass} value={credLevel} onChange={(e) => setCredLevel(e.target.value)}>
                    {['ENTRY', 'ASSOCIATE', 'LICENSED', 'CERTIFIED', 'PROFESSIONAL', 'SENIOR', 'MASTER'].map((level) => (
                      <option key={level} value={level}>{level.charAt(0) + level.slice(1).toLowerCase()}</option>
                    ))}
                  </select>
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-medium text-[#131B2E]">Document (photo or PDF)</span>
                  <input
                    required
                    type="file"
                    accept="image/*,application/pdf"
                    className="text-xs text-[#434655]"
                    onChange={(e) => setCredFile(e.target.files?.[0] ?? null)}
                  />
                </label>

                {communityId == null ? (
                  <p className="text-xs text-[#434655]">Choose a community workspace before submitting a credential.</p>
                ) : null}

                <button
                  type="submit"
                  disabled={busy || !credFile || providerId == null || communityId == null}
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[#004AC6] px-4 text-xs font-semibold text-white transition-opacity hover:opacity-95 disabled:opacity-50"
                >
                  <span>Submit Credential</span>
                </button>
              </form>
            </section>
          </div>
        )
      ) : null}

      {!loading && tab === 'insta-help' ? (
        instaBookings.length === 0 ? (
          <PortalEmptyState
            icon="bolt"
            title="No Insta-Help bookings"
            description="Instant on-demand service jobs assigned to you appear here."
          />
        ) : (
          <div className="flex flex-col gap-4">
            {instaBookings.map((b, idx) => {
              const ref = textOf(b, 'bookingRef', 'reference', 'ref', 'id');
              const status = textOf(b, 'status').toUpperCase();
              const isCompleted = status === 'COMPLETED';
              const isCancelled = status === 'CANCELLED';
              return (
                <article
                  key={String(ref || idx)}
                  className="flex flex-wrap items-center justify-between gap-5 rounded-xl border border-[#C3C6D7] bg-[#FAF8FF] p-5 shadow-xs sm:p-6"
                >
                  <div className="flex min-w-0 flex-1 flex-col gap-2">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <StatusBadge tone={statusTone(status)}>{status}</StatusBadge>
                      <span className="font-mono text-xs text-[#434655]">{ref}</span>
                    </div>
                    <h3 className="font-heading text-sm font-semibold text-[#131B2E]">
                      {textOf(b, 'serviceName', 'category', 'title')}
                    </h3>
                    <div className="flex flex-wrap items-center gap-4 text-xs text-[#434655]">
                      <span className="inline-flex items-center gap-1.5">
                        <MaterialIcon name="location_on" className="text-[16px]" />
                        <span>{textOf(b, 'address', 'flatNo')}</span>
                      </span>
                      <span className="inline-flex items-center gap-1.5 tabular-nums">
                        <MaterialIcon name="schedule" className="text-[16px]" />
                        <span>{textOf(b, 'scheduledSlot')}</span>
                      </span>
                    </div>
                  </div>

                  {ref !== '—' && !isCompleted && !isCancelled ? (
                    <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                      {status !== 'IN_PROGRESS' ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void runAction('Job started.', () => api.put(`/v1/insta-help/bookings/${ref}/start`))
                          }
                          className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[#004AC6] px-4 text-xs font-semibold text-white transition-opacity hover:opacity-95 disabled:opacity-50"
                        >
                          <MaterialIcon name="play_arrow" className="text-[18px]" />
                          <span>Start Job</span>
                        </button>
                      ) : null}
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          void runAction('Job marked completed.', () =>
                            api.put(`/v1/insta-help/bookings/${ref}/complete`),
                          )
                        }
                        className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[#006247] px-4 text-xs font-semibold text-white transition-opacity hover:opacity-95 disabled:opacity-50"
                      >
                        <MaterialIcon name="check_circle" className="text-[18px]" />
                        <span>Complete Job</span>
                      </button>
                    </div>
                  ) : (
                    <span className="text-xs font-medium text-[#434655]">No actions pending</span>
                  )}
                </article>
              );
            })}
          </div>
        )
      ) : null}

      {!loading && tab === 'requirements' ? (
        requirements.length === 0 ? (
          <PortalEmptyState
            icon="assignment"
            title="No open requirements"
            description="Resident home-service RFQs and requirements appear here."
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {requirements.map((r, idx) => {
              const status = textOf(r, 'status') === '—' ? 'Open' : textOf(r, 'status');
              return (
                <article
                  key={String(r.id ?? idx)}
                  className="flex flex-col gap-3 rounded-xl border border-[#C3C6D7] bg-[#FAF8FF] p-5 shadow-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-heading text-sm font-semibold text-[#131B2E]">
                      {textOf(r, 'title', 'category', 'serviceType')}
                    </h3>
                    <StatusBadge tone={statusTone(status)}>{status}</StatusBadge>
                  </div>
                  {r.description ? <p className="text-xs leading-relaxed text-[#434655]">{String(r.description)}</p> : null}
                  <div className="border-t border-[#C3C6D7] pt-3 text-xs text-[#434655] tabular-nums">
                    Budget: <strong className="text-[#131B2E]">{textOf(r, 'budget', 'estimatedBudget')}</strong>
                  </div>
                </article>
              );
            })}
          </div>
        )
      ) : null}
    </div>
  );
}
