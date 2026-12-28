import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  Input,
  NotificationBanner,
  PageHeader,
  Spinner,
  StatCard,
} from '@manacommunityapp/ui-kit';
import { api } from './lib/api';

export type ProviderExtTab = 'interiors' | 'insta-help' | 'requirements';
type AnyRec = Record<string, unknown>;

const TABS: { id: ProviderExtTab; label: string }[] = [
  { id: 'interiors', label: 'Interiors (Leads & Visits)' },
  { id: 'insta-help', label: 'Insta-Help Dispatch' },
  { id: 'requirements', label: 'Open Requirements' },
];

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

export default function ProviderInteriorsInstaHelpPage({
  initialTab = 'interiors',
  hasProviderProfile = true,
}: {
  initialTab?: ProviderExtTab;
  hasProviderProfile?: boolean;
}) {
  const [tab, setTab] = useState<ProviderExtTab>(initialTab);
  const [leads, setLeads] = useState<AnyRec[]>([]);
  const [siteVisits, setSiteVisits] = useState<AnyRec[]>([]);
  const [credentials, setCredentials] = useState<AnyRec[]>([]);
  const [instaBookings, setInstaBookings] = useState<AnyRec[]>([]);
  const [requirements, setRequirements] = useState<AnyRec[]>([]);

  const [credType, setCredType] = useState('');
  const [credNumber, setCredNumber] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ variant: 'success' | 'error'; text: string } | null>(null);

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
    } else {
      setLeads([]);
      setSiteVisits([]);
      setCredentials([]);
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
    if (!credType.trim() || !credNumber.trim()) return;
    await runAction('Credential submitted for review.', async () => {
      await api.post('/service-platform/interiors/providers/me/credentials', {
        credentialType: credType.trim(),
        documentNumber: credNumber.trim(),
      });
      setCredType('');
      setCredNumber('');
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <PageHeader
          title="Interiors & Insta-Help"
          description="Manage interior design leads, site visits, credentials, instant help bookings, and open homeowner requirements."
        />
        <Button size="sm" variant="outline" onClick={() => void loadAll()} disabled={loading || busy}>
          Refresh
        </Button>
      </div>

      {notice ? (
        <NotificationBanner variant={notice.variant} onDismiss={() => setNotice(null)}>
          {notice.text}
        </NotificationBanner>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Interior leads" value={loading ? '…' : String(leads.length)} />
        <StatCard label="Site visits" value={loading ? '…' : String(siteVisits.length)} />
        <StatCard label="Insta-Help jobs" value={loading ? '…' : String(instaBookings.length)} />
        <StatCard label="Open requirements" value={loading ? '…' : String(requirements.length)} />
      </div>

      <div role="tablist" aria-label="Interiors and Insta-Help sections" className="flex flex-wrap gap-2 border-b border-[var(--border)] pb-3">
        {TABS.map((item) => {
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(item.id)}
              className={`rounded-lg px-3.5 py-2 text-sm font-medium transition-colors ${
                active
                  ? 'bg-[var(--primary)] text-white shadow-xs'
                  : 'border border-[var(--border)] bg-[var(--card)] text-[var(--foreground)] hover:bg-[var(--muted)]'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      {loading ? (
        <Card><CardContent className="grid min-h-36 place-items-center p-6"><Spinner label="Loading leads and bookings" /></CardContent></Card>
      ) : null}

      {!loading && tab === 'interiors' ? (
        !hasProviderProfile ? (
          <Card>
            <CardContent className="space-y-2 p-6">
              <EmptyState title="Provider registration required" description="Register your service provider profile in Services to receive interior leads, manage site visits, and submit credentials." />
            </CardContent>
          </Card>
        ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader><CardTitle>Project Leads ({leads.length})</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {leads.length === 0 ? (
                <EmptyState title="No interior leads yet" description="Homeowner project inquiries routed to your studio appear here." />
              ) : leads.map((lead, idx) => (
                <div key={String(lead.id ?? idx)} className="rounded-lg border border-[var(--border)] p-3 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold">{textOf(lead, 'title', 'projectName', 'homeownerName')}</span>
                    <Badge>{textOf(lead, 'status')}</Badge>
                  </div>
                  <p className="text-xs text-[var(--muted-foreground)]">{textOf(lead, 'propertyType', 'scope', 'budget')}</p>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Site Visits ({siteVisits.length})</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {siteVisits.length === 0 ? (
                <EmptyState title="No scheduled site visits" description="Upcoming apartment inspections and consultations appear here." />
              ) : siteVisits.map((visit, idx) => (
                <div key={String(visit.id ?? idx)} className="rounded-lg border border-[var(--border)] p-3 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold">{textOf(visit, 'projectTitle', 'flatNo', 'location')}</span>
                    <Badge variant="success">{textOf(visit, 'status')}</Badge>
                  </div>
                  <p className="text-xs text-[var(--muted-foreground)]">{textOf(visit, 'scheduledAt', 'visitDate')}</p>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card className="lg:col-span-2">
            <CardHeader><CardTitle>Studio Credentials ({credentials.length})</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <form className="flex flex-wrap gap-2" onSubmit={(e) => void addCredential(e)}>
                <Input required placeholder="Credential type (e.g. GST, RERA, ISO)" value={credType} onChange={(e) => setCredType(e.target.value)} className="min-w-48 flex-1" />
                <Input required placeholder="Document / license number" value={credNumber} onChange={(e) => setCredNumber(e.target.value)} className="min-w-48 flex-1" />
                <Button type="submit" size="sm" disabled={busy}>Submit credential</Button>
              </form>
              {credentials.map((c, idx) => (
                <div key={String(c.id ?? idx)} className="flex items-center justify-between rounded-lg border border-[var(--border)] p-3 text-sm">
                  <span><strong>{textOf(c, 'credentialType', 'type')}</strong> · {textOf(c, 'documentNumber', 'reference')}</span>
                  <Badge variant={textOf(c, 'status').toUpperCase() === 'APPROVED' ? 'success' : 'warning'}>{textOf(c, 'status') === '—' ? 'Pending' : textOf(c, 'status')}</Badge>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
        )
      ) : null}

      {!loading && tab === 'insta-help' ? (
        instaBookings.length === 0 ? (
          <Card><CardContent className="p-6"><EmptyState title="No Insta-Help bookings" description="Instant on-demand service jobs assigned to you appear here." /></CardContent></Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {instaBookings.map((b, idx) => {
              const ref = textOf(b, 'bookingRef', 'reference', 'ref', 'id');
              const status = textOf(b, 'status').toUpperCase();
              return (
                <Card key={String(ref || idx)}>
                  <CardContent className="space-y-2.5 p-5 text-sm">
                    <div className="flex items-start justify-between gap-2">
                      <h2 className="font-semibold">{textOf(b, 'serviceName', 'category', 'title')}</h2>
                      <Badge variant={status === 'COMPLETED' ? 'success' : 'warning'}>{status}</Badge>
                    </div>
                    <p className="text-xs text-[var(--muted-foreground)]">Ref: {ref} · {textOf(b, 'address', 'flatNo', 'scheduledSlot')}</p>
                    {ref !== '—' && status !== 'COMPLETED' && status !== 'CANCELLED' ? (
                      <div className="flex flex-wrap gap-2">
                        {status !== 'IN_PROGRESS' ? (
                          <Button size="sm" variant="outline" disabled={busy} onClick={() => void runAction('Job started.', () => api.put(`/v1/insta-help/bookings/${ref}/start`))}>
                            Start job
                          </Button>
                        ) : null}
                        <Button size="sm" disabled={busy} onClick={() => void runAction('Job marked completed.', () => api.put(`/v1/insta-help/bookings/${ref}/complete`))}>
                          Complete job
                        </Button>
                      </div>
                    ) : null}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )
      ) : null}

      {!loading && tab === 'requirements' ? (
        requirements.length === 0 ? (
          <Card><CardContent className="p-6"><EmptyState title="No open requirements" description="Resident home-service RFQs and requirements appear here." /></CardContent></Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {requirements.map((r, idx) => (
              <Card key={String(r.id ?? idx)}>
                <CardContent className="space-y-2 p-5 text-sm">
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="font-semibold">{textOf(r, 'title', 'category', 'serviceType')}</h2>
                    <Badge>{textOf(r, 'status') === '—' ? 'Open' : textOf(r, 'status')}</Badge>
                  </div>
                  {r.description ? <p className="text-[var(--muted-foreground)]">{String(r.description)}</p> : null}
                  <p className="text-xs text-[var(--muted-foreground)]">Budget: {textOf(r, 'budget', 'estimatedBudget')}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        )
      ) : null}
    </div>
  );
}
