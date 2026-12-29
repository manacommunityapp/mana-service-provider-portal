import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { createAutomationApi, createServiceProviderApi, type CreateProviderOfferingRequest, type ProviderServiceOffering, type ServiceCategorySummary, type ServiceDomainSummary, type ServiceProviderProfile } from '@manacommunityapp/api-sdk';
import { Badge, Button, Card, CardContent, Input, PageHeader, Spinner } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';

const providerApi = createServiceProviderApi(api);
const automationApi = createAutomationApi();
type OfferingForm = { categoryId: string; title: string; description: string; basePrice: string; pricingUnit: string; estimatedDurationMinutes: string; minOrderValue: string; tags: string };
const blankOffering: OfferingForm = { categoryId: '', title: '', description: '', basePrice: '', pricingUnit: 'FLAT', estimatedDurationMinutes: '', minOrderValue: '', tags: '' };

function flattenCategories(domains: ServiceDomainSummary[]): ServiceCategorySummary[] {
  const result: ServiceCategorySummary[] = [];
  const visit = (category: ServiceCategorySummary) => { if (category.active) result.push(category); category.subCategories?.forEach(visit); };
  domains.filter((domain) => domain.active).forEach((domain) => domain.categories?.forEach(visit));
  return result;
}

export default function ServicesPage({ communityId, canViewCatalog, onRegistered }: { communityId?: number; canViewCatalog: boolean; onRegistered(profile: ServiceProviderProfile): void }) {
  const [profile, setProfile] = useState<ServiceProviderProfile | null>(null);
  const [offerings, setOfferings] = useState<ProviderServiceOffering[]>([]);
  const [domains, setDomains] = useState<ServiceDomainSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<OfferingForm>(blankOffering);
  const [registerName, setRegisterName] = useState('');
  const [registerType, setRegisterType] = useState<'INDIVIDUAL' | 'COMPANY'>('INDIVIDUAL');
  const [registerPhone, setRegisterPhone] = useState('');
  const [registerBio, setRegisterBio] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [aiHint, setAiHint] = useState('');
  const [aiBusy, setAiBusy] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const generation = useRef(0);
  const mounted = useRef(false);
  const mutation = useRef(false);
  const categories = useMemo(() => flattenCategories(domains), [domains]);

  const refresh = useCallback(async () => {
    if (!mounted.current) return;
    const current = ++generation.current;
    setLoading(true); setError('');
    try {
      const profiles = await providerApi.getMyProfiles();
      const selected = profiles.find((item) => communityId == null ? item.communityId == null : item.communityId === communityId) ?? null;
      const [nextOfferings, nextDomains] = await Promise.all([
        selected ? providerApi.getMyOfferings(selected.communityId ?? communityId) : Promise.resolve([]),
        canViewCatalog ? providerApi.getServiceDomains() : Promise.resolve([]),
      ]);
      if (!mounted.current || current !== generation.current) return;
      setProfile(selected); setOfferings(nextOfferings); setDomains(nextDomains); setLoadFailed(false);
    } catch (cause) { if (mounted.current && current === generation.current) { setLoadFailed(true); setError(cause instanceof Error ? cause.message : 'Could not load provider services.'); } }
    finally { if (mounted.current && current === generation.current) setLoading(false); }
  }, [canViewCatalog, communityId]);

  useEffect(() => { mounted.current = true; void refresh(); return () => { mounted.current = false; ++generation.current; }; }, [refresh]);

  function editOffering(offering: ProviderServiceOffering) {
    setEditingId(offering.id);
    setForm({ categoryId: String(offering.categoryId), title: offering.title, description: offering.description ?? '', basePrice: String(offering.basePrice), pricingUnit: offering.pricingUnit, estimatedDurationMinutes: offering.estimatedDurationMinutes == null ? '' : String(offering.estimatedDurationMinutes), minOrderValue: offering.minOrderValue == null ? '' : String(offering.minOrderValue), tags: offering.tags ?? '' });
  }

  function buildPayload(): CreateProviderOfferingRequest {
    return { categoryId: Number(form.categoryId), title: form.title.trim(), description: form.description.trim() || undefined, basePrice: Number(form.basePrice), pricingUnit: form.pricingUnit, estimatedDurationMinutes: form.estimatedDurationMinutes ? Number(form.estimatedDurationMinutes) : undefined, minOrderValue: form.minOrderValue ? Number(form.minOrderValue) : undefined, tags: form.tags.trim() || undefined, communityId: profile?.communityId ?? communityId };
  }

  async function saveOffering(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (mutation.current || loadFailed || loading || profile?.verificationStatus !== 'VERIFIED' || !canViewCatalog) return;
    mutation.current = true; setSaving(true); setError(''); setNotice('');
    try {
      const payload = buildPayload();
      if (editingId == null) await providerApi.createOffering(payload);
      else await providerApi.updateOffering(editingId, payload);
      if (!mounted.current) return;
      setForm(blankOffering); setEditingId(null); setNotice(editingId == null ? 'Service offering created.' : 'Service offering updated.'); await refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not save this service offering.'); }
    finally { mutation.current = false; if (mounted.current) setSaving(false); }
  }

  async function deleteOffering(offering: ProviderServiceOffering) {
    if (mutation.current || loadFailed || loading || profile?.verificationStatus !== 'VERIFIED') return;
    if (!window.confirm(`Remove “${offering.title}” from your service catalog?`)) return;
    mutation.current = true;
    setDeletingId(offering.id); setError(''); setNotice('');
    try { await providerApi.deleteOffering(offering.id); setNotice('Service offering removed.'); await refresh(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not remove this offering.'); }
    finally { mutation.current = false; if (mounted.current) setDeletingId(null); }
  }

  async function register(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (mutation.current || loading || loadFailed || profile || communityId == null) return;
    mutation.current = true; setSaving(true); setError(''); setNotice('');
    try {
      // The backend refuses a profile without a portfolio, so a new one starts with an empty list.
      const created = await providerApi.registerProfile({ providerType: registerType, portfolio: '[]', communityId, businessName: registerName.trim() || undefined, phone: registerPhone.trim() || undefined, bio: registerBio.trim() || undefined });
      if (!mounted.current) return;
      onRegistered(created);
      setProfile(created); setNotice('Provider profile submitted. Offerings can be published after verification.'); await refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not submit the provider profile.'); }
    finally { mutation.current = false; if (mounted.current) setSaving(false); }
  }

  if (loading) return <div className="space-y-5"><PageHeader title="Services" description="Loading your provider workspace." /><Spinner label="Loading provider service catalog" /></div>;
  if (loadFailed) return <div className="space-y-5"><PageHeader title="Services" description="Your provider workspace could not be loaded." /><p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p><Button variant="outline" onClick={() => void refresh()}>Retry</Button></div>;
  return <div className="space-y-5">
    <PageHeader title="Services" description="Manage the services attached to your provider account." actions={<div className="flex gap-2">
      <Button variant="outline" disabled={aiBusy} onClick={() => void (async () => {
        setAiBusy(true);
        try {
          const res = await automationApi.triggerWorkflow<object, { tip: string }>(
            'worker-schedule-optimizer',
            { offeringCount: offerings.length, communityId },
          );
          setAiHint(res.status === 'success' ? res.data.tip : 'The AI schedule optimizer is not available right now, so there is no suggestion.');
        } finally { setAiBusy(false); }
      })()}>{aiBusy ? 'Optimizing…' : 'AI Schedule Optimizer'}</Button>
      <Button variant="outline" onClick={() => void refresh()}>Refresh</Button>
    </div>} />
    {aiHint ? <p className="rounded-lg border border-indigo-200 bg-indigo-50 p-3 text-xs text-indigo-900">{aiHint}</p> : null}
    {error ? <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p> : null}
    {notice ? <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p> : null}
    {!profile ? <Card><CardContent className="space-y-4 p-5"><PageHeader title="Register as a service provider" description="Your profile is scoped to the selected community and must be verified before service offerings can be published." /><form className="grid gap-3 sm:grid-cols-2" onSubmit={(event) => void register(event)}>
      <label className="space-y-1 text-sm">Provider type<select className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3" value={registerType} onChange={(event) => setRegisterType(event.target.value as 'INDIVIDUAL' | 'COMPANY')}><option value="INDIVIDUAL">Individual</option><option value="COMPANY">Company</option></select></label>
      <Input aria-label="Business name" placeholder="Business name (optional)" value={registerName} onChange={(event) => setRegisterName(event.target.value)} />
      <Input aria-label="Phone" placeholder="Phone" value={registerPhone} onChange={(event) => setRegisterPhone(event.target.value)} />
      <Input aria-label="Provider bio" placeholder="Short service description" value={registerBio} onChange={(event) => setRegisterBio(event.target.value)} />
      <Button type="submit" disabled={saving || communityId == null}>{saving ? 'Submitting…' : 'Submit provider profile'}</Button>
    </form></CardContent></Card> : <>
      <Card><CardContent className="flex flex-wrap items-center justify-between gap-3 p-5"><div><h2 className="font-semibold">{profile.businessName || 'Provider account'}</h2><p className="text-sm text-slate-600">{profile.communityName || `Community ${profile.communityId ?? communityId ?? 'not selected'}`}</p></div><Badge variant={profile.verificationStatus === 'VERIFIED' ? 'success' : 'warning'}>{profile.verificationStatus.replaceAll('_', ' ')}</Badge></CardContent></Card>
      {profile.verificationStatus === 'VERIFIED' ? <Card><CardContent className="space-y-4 p-5"><div className="flex items-center justify-between"><h2 className="font-semibold">{editingId == null ? 'Add a service offering' : `Edit offering #${editingId}`}</h2>{editingId != null ? <Button size="sm" variant="ghost" onClick={() => { setEditingId(null); setForm(blankOffering); }}>Cancel edit</Button> : null}</div>
        {!canViewCatalog ? <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">Your account needs View Service Catalog permission to choose a service category.</p> : categories.length === 0 ? <p className="text-sm text-slate-600">No active categories are available in this community.</p> : <form className="grid gap-3 md:grid-cols-2 xl:grid-cols-4" onSubmit={(event) => void saveOffering(event)}>
          <label className="space-y-1 text-sm">Category<select required className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3" value={form.categoryId} onChange={(event) => setForm((old) => ({ ...old, categoryId: event.target.value }))}><option value="">Select category</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label>
          <Input required aria-label="Service title" placeholder="Service title" value={form.title} onChange={(event) => setForm((old) => ({ ...old, title: event.target.value }))} />
          <Input required min="0" step="0.01" type="number" aria-label="Base price" placeholder="Base price" value={form.basePrice} onChange={(event) => setForm((old) => ({ ...old, basePrice: event.target.value }))} />
          <label className="space-y-1 text-sm">Pricing unit<select className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3" value={form.pricingUnit} onChange={(event) => setForm((old) => ({ ...old, pricingUnit: event.target.value }))}><option value="FLAT">Flat</option><option value="HOURLY">Hourly</option><option value="PER_UNIT">Per unit</option><option value="CUSTOM">Custom</option></select></label>
          <Input aria-label="Duration" min="1" type="number" placeholder="Duration (minutes)" value={form.estimatedDurationMinutes} onChange={(event) => setForm((old) => ({ ...old, estimatedDurationMinutes: event.target.value }))} />
          <Input aria-label="Minimum order value" min="0" step="0.01" type="number" placeholder="Minimum order (optional)" value={form.minOrderValue} onChange={(event) => setForm((old) => ({ ...old, minOrderValue: event.target.value }))} />
          <Input aria-label="Tags" placeholder="Tags (optional)" value={form.tags} onChange={(event) => setForm((old) => ({ ...old, tags: event.target.value }))} />
          <Input aria-label="Description" placeholder="Description (optional)" value={form.description} onChange={(event) => setForm((old) => ({ ...old, description: event.target.value }))} />
          <Button type="submit" disabled={saving}>{saving ? 'Saving…' : editingId == null ? 'Add offering' : 'Save changes'}</Button>
        </form>}
      </CardContent></Card> : <Card><CardContent className="p-5"><p className="text-sm text-slate-700">Your profile is awaiting community verification. Service offerings are disabled until the backend marks the provider verified.</p></CardContent></Card>}
      <Card><CardContent className="space-y-4 p-5"><h2 className="font-semibold">Your offerings <span className="text-slate-500">({offerings.length})</span></h2>{offerings.length === 0 ? <p className="py-5 text-center text-sm text-slate-500">No service offerings yet.</p> : <div className="grid gap-3 md:grid-cols-2">{offerings.map((offering) => <div key={offering.id} className="rounded-lg border border-slate-200 p-4"><div className="flex items-start justify-between gap-3"><div><h3 className="font-medium">{offering.title}</h3><p className="text-sm text-slate-600">{offering.categoryName || 'Service category'} · ₹{offering.basePrice} / {offering.pricingUnit.toLowerCase()}</p></div><Badge variant={offering.available ? 'success' : 'default'}>{offering.available ? 'Available' : 'Paused'}</Badge></div>{offering.description ? <p className="mt-2 text-sm text-slate-600">{offering.description}</p> : null}{profile.verificationStatus === 'VERIFIED' ? <div className="mt-3 flex gap-2"><Button size="sm" variant="outline" onClick={() => editOffering(offering)}>Edit</Button><Button size="sm" variant="danger" disabled={deletingId === offering.id} onClick={() => void deleteOffering(offering)}>{deletingId === offering.id ? 'Removing…' : 'Remove'}</Button></div> : null}</div>)}</div>}</CardContent></Card>
    </>}
  </div>;
}
