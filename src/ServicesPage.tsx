import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Modal, NodControlPanel } from '@manacommunityapp/ui-kit';
import {
  createAutomationApi,
  createNodApi,
  createServiceProviderApi,
  NOD_PORTAL_PROFILES,
  type CreateProviderOfferingRequest,
  type ProviderServiceOffering,
  type ServiceCategorySummary,
  type ServiceDomainSummary,
  type ServiceProviderProfile,
} from '@manacommunityapp/api-sdk';
import { api } from './lib/api';
import {
  FeedbackBanner,
  MaterialIcon,
  PortalEmptyState,
  PortalErrorState,
  PortalLoadingSkeleton,
  StatusBadge,
} from './components/PortalUi';

const providerApi = createServiceProviderApi(api);
const automationApi = createAutomationApi();
const nodApi = createNodApi({ portal: 'service-provider' });
const nodProfile = NOD_PORTAL_PROFILES['service-provider'];

type OfferingForm = {
  categoryId: string;
  title: string;
  description: string;
  basePrice: string;
  pricingUnit: string;
  estimatedDurationMinutes: string;
  minOrderValue: string;
  tags: string;
};

const blankOffering: OfferingForm = {
  categoryId: '',
  title: '',
  description: '',
  basePrice: '',
  pricingUnit: 'FLAT',
  estimatedDurationMinutes: '',
  minOrderValue: '',
  tags: '',
};

const fieldClass =
  'h-10 w-full rounded-lg border border-[#C3C6D7] bg-[#FFFFFF] px-3 text-xs text-[#131B2E] placeholder:text-[#64748B] focus:border-[#004AC6] focus:outline-none focus:ring-2 focus:ring-[#004AC6]/20';

function flattenCategories(domains: ServiceDomainSummary[]): ServiceCategorySummary[] {
  const result: ServiceCategorySummary[] = [];
  const visit = (category: ServiceCategorySummary) => {
    if (category.active) result.push(category);
    category.subCategories?.forEach(visit);
  };
  domains.filter((domain) => domain.active).forEach((domain) => domain.categories?.forEach(visit));
  return result;
}

function formatPricingUnit(unit: string): string {
  return unit.replaceAll('_', ' ').toLowerCase();
}

export default function ServicesPage({
  communityId,
  canViewCatalog,
  onRegistered,
}: {
  communityId?: number;
  canViewCatalog: boolean;
  onRegistered(profile: ServiceProviderProfile): void;
}) {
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
    setLoading(true);
    setError('');
    try {
      const profiles = await providerApi.getMyProfiles();
      const selected =
        profiles.find((item) => (communityId == null ? item.communityId == null : item.communityId === communityId)) ??
        null;
      const [nextOfferings, nextDomains] = await Promise.all([
        selected ? providerApi.getMyOfferings(selected.communityId ?? communityId) : Promise.resolve([]),
        canViewCatalog ? providerApi.getServiceDomains() : Promise.resolve([]),
      ]);
      if (!mounted.current || current !== generation.current) return;
      setProfile(selected);
      setOfferings(nextOfferings);
      setDomains(nextDomains);
      setLoadFailed(false);
    } catch (cause) {
      if (mounted.current && current === generation.current) {
        setLoadFailed(true);
        setError(cause instanceof Error ? cause.message : 'Could not load provider services.');
      }
    } finally {
      if (mounted.current && current === generation.current) setLoading(false);
    }
  }, [canViewCatalog, communityId]);

  useEffect(() => {
    mounted.current = true;
    void refresh();
    return () => {
      mounted.current = false;
      ++generation.current;
    };
  }, [refresh]);

  function editOffering(offering: ProviderServiceOffering) {
    setEditingId(offering.id);
    setForm({
      categoryId: String(offering.categoryId),
      title: offering.title,
      description: offering.description ?? '',
      basePrice: String(offering.basePrice),
      pricingUnit: offering.pricingUnit,
      estimatedDurationMinutes:
        offering.estimatedDurationMinutes == null ? '' : String(offering.estimatedDurationMinutes),
      minOrderValue: offering.minOrderValue == null ? '' : String(offering.minOrderValue),
      tags: offering.tags ?? '',
    });
  }

  function buildPayload(): CreateProviderOfferingRequest {
    return {
      categoryId: Number(form.categoryId),
      title: form.title.trim(),
      description: form.description.trim() || undefined,
      basePrice: Number(form.basePrice),
      pricingUnit: form.pricingUnit,
      estimatedDurationMinutes: form.estimatedDurationMinutes ? Number(form.estimatedDurationMinutes) : undefined,
      minOrderValue: form.minOrderValue ? Number(form.minOrderValue) : undefined,
      tags: form.tags.trim() || undefined,
      communityId: profile?.communityId ?? communityId,
    };
  }

  async function saveOffering(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (mutation.current || loadFailed || loading || profile?.verificationStatus !== 'VERIFIED' || !canViewCatalog) return;
    mutation.current = true;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const payload = buildPayload();
      if (editingId == null) await providerApi.createOffering(payload);
      else await providerApi.updateOffering(editingId, payload);
      if (!mounted.current) return;
      setForm(blankOffering);
      setEditingId(null);
      setNotice(editingId == null ? 'Service offering created and published.' : 'Service offering updated.');
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save this service offering.');
    } finally {
      mutation.current = false;
      if (mounted.current) setSaving(false);
    }
  }

  const [pendingDeleteOffering, setPendingDeleteOffering] = useState<ProviderServiceOffering | null>(null);

  function deleteOffering(offering: ProviderServiceOffering) {
    if (mutation.current || loadFailed || loading || profile?.verificationStatus !== 'VERIFIED') return;
    setPendingDeleteOffering(offering);
  }

  async function confirmDeleteOffering() {
    const offering = pendingDeleteOffering;
    if (!offering || mutation.current || loadFailed || loading || profile?.verificationStatus !== 'VERIFIED') return;
    setPendingDeleteOffering(null);
    mutation.current = true;
    setDeletingId(offering.id);
    setError('');
    setNotice('');
    try {
      await providerApi.deleteOffering(offering.id);
      setNotice('Service offering removed.');
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not remove this offering.');
    } finally {
      mutation.current = false;
      if (mounted.current) setDeletingId(null);
    }
  }

  async function register(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (mutation.current || loading || loadFailed || profile) return;
    mutation.current = true;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      // The backend refuses a profile without a portfolio, so a new one starts with an empty list.
      const created = await providerApi.registerProfile({
        providerType: registerType,
        portfolio: '[]',
        communityId,
        businessName: registerName.trim() || undefined,
        phone: registerPhone.trim() || undefined,
        bio: registerBio.trim() || undefined,
      });
      if (!mounted.current) return;
      onRegistered(created);
      setProfile(created);
      setNotice('Provider profile submitted. Offerings can be published after verification.');
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not submit the provider profile.');
    } finally {
      mutation.current = false;
      if (mounted.current) setSaving(false);
    }
  }

  const headerBar = (
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div className="flex flex-col gap-1">
        <h2 className="font-heading text-xl font-bold tracking-tight text-[#131B2E]">Service Catalog</h2>
        <p className="text-xs text-[#434655]">Manage your provider registration and published offerings.</p>
      </div>
      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          disabled={aiBusy || loading || loadFailed}
          onClick={() =>
            void (async () => {
              setAiBusy(true);
              try {
                const res = await automationApi.triggerWorkflow<object, { tip: string }>(
                  'worker-schedule-optimizer',
                  { offeringCount: offerings.length, communityId },
                );
                setAiHint(
                  res.status === 'success'
                    ? res.data.tip
                    : 'The AI schedule optimizer is not available right now, so there is no suggestion.',
                );
              } finally {
                setAiBusy(false);
              }
            })()
          }
          className="inline-flex h-9 items-center gap-2 rounded-lg border border-[#C3C6D7] bg-[#FFFFFF] px-3.5 text-xs font-semibold text-[#131B2E] transition-colors hover:bg-[#F2F3FF] disabled:opacity-50"
        >
          <MaterialIcon name="auto_awesome" className="text-[18px] text-[#004AC6]" />
          <span>{aiBusy ? 'Optimizing…' : 'AI Schedule Optimizer'}</span>
        </button>
        <button
          type="button"
          disabled={loading}
          onClick={() => void refresh()}
          className="inline-flex h-9 items-center gap-2 rounded-lg border border-[#C3C6D7] bg-[#FFFFFF] px-3.5 text-xs font-semibold text-[#131B2E] transition-colors hover:bg-[#F2F3FF] disabled:opacity-50"
        >
          <MaterialIcon name="refresh" className="text-[18px]" />
          <span>Refresh</span>
        </button>
      </div>
    </div>
  );

  if (loading) {
    return (
      <div className="flex flex-col gap-4">
        {headerBar}
        <PortalLoadingSkeleton label="Loading provider service catalog" cards={2} />
      </div>
    );
  }

  if (loadFailed) {
    return (
      <div className="flex flex-col gap-4">
        {headerBar}
        <PortalErrorState
          title="Could not load provider services"
          message={error || 'Your provider workspace could not be loaded.'}
          onRetry={() => void refresh()}
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {headerBar}

      {aiHint ? (
        <FeedbackBanner variant="info" onDismiss={() => setAiHint('')}>
          {aiHint}
        </FeedbackBanner>
      ) : null}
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

      {!profile ? (
        <section className="rounded-xl border border-[#C3C6D7] bg-[#FAF8FF] p-6 shadow-xs">
          <div className="border-b border-[#C3C6D7] pb-4">
            <h3 className="font-heading text-sm font-bold text-[#131B2E]">Register as a service provider</h3>
            <p className="mt-1 text-xs text-[#434655]">
              Your profile is scoped to the selected community and must be verified before service offerings can be published.
            </p>
          </div>
          <form className="mt-5 grid gap-4 sm:grid-cols-2" onSubmit={(event) => void register(event)}>
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-[#131B2E]">Provider type</span>
              <select
                className={fieldClass}
                value={registerType}
                onChange={(event) => setRegisterType(event.target.value as 'INDIVIDUAL' | 'COMPANY')}
              >
                <option value="INDIVIDUAL">Individual</option>
                <option value="COMPANY">Company</option>
              </select>
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-[#131B2E]">Business name (optional)</span>
              <input
                aria-label="Business name"
                placeholder="e.g., Kulkarni Home & HVAC Services"
                className={fieldClass}
                value={registerName}
                onChange={(event) => setRegisterName(event.target.value)}
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-[#131B2E]">Phone</span>
              <input
                aria-label="Phone"
                placeholder="e.g., +91 98450 22190"
                className={fieldClass}
                value={registerPhone}
                onChange={(event) => setRegisterPhone(event.target.value)}
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-[#131B2E]">Provider bio</span>
              <input
                aria-label="Provider bio"
                placeholder="Short service description"
                className={fieldClass}
                value={registerBio}
                onChange={(event) => setRegisterBio(event.target.value)}
              />
            </label>
            <div className="sm:col-span-2 flex justify-end pt-2">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[#004AC6] px-5 text-xs font-semibold text-white transition-opacity hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <MaterialIcon name="person_add" className="text-[18px]" />
                <span>{saving ? 'Submitting…' : 'Submit provider profile'}</span>
              </button>
            </div>
          </form>
        </section>
      ) : (
        <>
          {/* Provider Identity Card */}
          <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#C3C6D7] bg-[#FAF8FF] p-4 shadow-xs">
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#EAEDFF] text-[#004AC6]">
                <MaterialIcon name="storefront" className="text-[20px]" />
              </div>
              <div className="flex flex-col gap-1">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h3 className="font-heading text-sm font-semibold text-[#131B2E]">
                    {profile.businessName || 'Provider account'}
                  </h3>
                  <StatusBadge tone={profile.verificationStatus === 'VERIFIED' ? 'success' : 'warning'}>
                    {profile.verificationStatus.replaceAll('_', ' ')}
                  </StatusBadge>
                </div>
                <p className="text-xs text-[#434655]">
                  {profile.providerType || 'Provider'} ·{' '}
                  {profile.communityName || ((profile.communityId ?? communityId) != null ? `Community ${profile.communityId ?? communityId}` : 'Independent (Global)')}
                </p>
              </div>
            </div>
            <span className="rounded-lg border border-[#C3C6D7] bg-[#F2F3FF] px-3 py-1.5 font-mono text-xs text-[#434655]">
              PRV-{profile.id}
            </span>
          </section>

          {/* Two-column Verified Catalog Workspace */}
          {profile.verificationStatus === 'VERIFIED' ? (
            <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-12">
              {/* Left: Add / Edit Offering Form (5 cols) */}
              <section className="flex flex-col gap-4 rounded-xl border border-[#C3C6D7] bg-[#FAF8FF] p-6 shadow-xs xl:col-span-5">
                <div className="flex items-center justify-between border-b border-[#C3C6D7] pb-3">
                  <div>
                    <h3 className="font-heading text-sm font-bold text-[#131B2E]">
                      {editingId == null ? 'Add Offering' : `Edit Offering #${editingId}`}
                    </h3>
                    <p className="text-xs text-[#434655]">Create or update a service in your catalog.</p>
                  </div>
                  {editingId != null ? (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(null);
                        setForm(blankOffering);
                      }}
                      className="text-xs font-semibold text-[#004AC6] hover:underline"
                    >
                      Cancel edit
                    </button>
                  ) : null}
                </div>

                {!canViewCatalog ? (
                  <FeedbackBanner variant="warning">
                    Your account needs View Service Catalog permission to choose a service category.
                  </FeedbackBanner>
                ) : categories.length === 0 ? (
                  <p className="text-xs text-[#434655]">No active categories are available in this community.</p>
                ) : (
                  <form className="flex flex-col gap-4" onSubmit={(event) => void saveOffering(event)}>
                    <label className="flex flex-col gap-1.5">
                      <span className="text-xs font-medium text-[#131B2E]">Category</span>
                      <select
                        required
                        className={fieldClass}
                        value={form.categoryId}
                        onChange={(event) => setForm((old) => ({ ...old, categoryId: event.target.value }))}
                      >
                        <option value="">Select category</option>
                        {categories.map((category) => (
                          <option key={category.id} value={category.id}>
                            {category.name}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="flex flex-col gap-1.5">
                      <span className="text-xs font-medium text-[#131B2E]">Offering title</span>
                      <input
                        required
                        aria-label="Service title"
                        placeholder="e.g., Split AC Deep Cleaning"
                        className={fieldClass}
                        value={form.title}
                        onChange={(event) => setForm((old) => ({ ...old, title: event.target.value }))}
                      />
                    </label>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <label className="flex flex-col gap-1.5">
                        <span className="text-xs font-medium text-[#131B2E]">Base price (INR)</span>
                        <input
                          required
                          min="0"
                          step="0.01"
                          type="number"
                          aria-label="Base price"
                          placeholder="699"
                          className={`${fieldClass} tabular-nums`}
                          value={form.basePrice}
                          onChange={(event) => setForm((old) => ({ ...old, basePrice: event.target.value }))}
                        />
                      </label>

                      <label className="flex flex-col gap-1.5">
                        <span className="text-xs font-medium text-[#131B2E]">Pricing unit</span>
                        <select
                          className={fieldClass}
                          value={form.pricingUnit}
                          onChange={(event) => setForm((old) => ({ ...old, pricingUnit: event.target.value }))}
                        >
                          <option value="FLAT">Flat</option>
                          <option value="HOURLY">Hourly</option>
                          <option value="PER_UNIT">Per unit</option>
                          <option value="CUSTOM">Custom</option>
                        </select>
                      </label>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <label className="flex flex-col gap-1.5">
                        <span className="text-xs font-medium text-[#131B2E]">Duration (minutes)</span>
                        <input
                          aria-label="Duration"
                          min="1"
                          type="number"
                          placeholder="60"
                          className={`${fieldClass} tabular-nums`}
                          value={form.estimatedDurationMinutes}
                          onChange={(event) =>
                            setForm((old) => ({ ...old, estimatedDurationMinutes: event.target.value }))
                          }
                        />
                      </label>

                      <label className="flex flex-col gap-1.5">
                        <span className="text-xs font-medium text-[#131B2E]">Minimum order (optional)</span>
                        <input
                          aria-label="Minimum order value"
                          min="0"
                          step="0.01"
                          type="number"
                          placeholder="1"
                          className={`${fieldClass} tabular-nums`}
                          value={form.minOrderValue}
                          onChange={(event) => setForm((old) => ({ ...old, minOrderValue: event.target.value }))}
                        />
                      </label>
                    </div>

                    <label className="flex flex-col gap-1.5">
                      <span className="text-xs font-medium text-[#131B2E]">Tags (optional)</span>
                      <input
                        aria-label="Tags"
                        placeholder="ac-service, foam-jet"
                        className={fieldClass}
                        value={form.tags}
                        onChange={(event) => setForm((old) => ({ ...old, tags: event.target.value }))}
                      />
                    </label>

                    <label className="flex flex-col gap-1.5">
                      <span className="text-xs font-medium text-[#131B2E]">Description (optional)</span>
                      <textarea
                        rows={3}
                        aria-label="Description"
                        placeholder="Describe what is included in this service offering..."
                        className="w-full rounded-lg border border-[#C3C6D7] bg-[#FFFFFF] p-3 text-xs text-[#131B2E] placeholder:text-[#64748B] focus:border-[#004AC6] focus:outline-none focus:ring-2 focus:ring-[#004AC6]/20"
                        value={form.description}
                        onChange={(event) => setForm((old) => ({ ...old, description: event.target.value }))}
                      />
                    </label>

                    <div className="flex items-center justify-end gap-3 pt-2">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(null);
                          setForm(blankOffering);
                        }}
                        className="inline-flex h-10 items-center justify-center rounded-lg border border-[#C3C6D7] bg-[#FFFFFF] px-4 text-xs font-semibold text-[#131B2E] hover:bg-[#F2F3FF]"
                      >
                        Clear
                      </button>
                      <button
                        type="submit"
                        disabled={saving}
                        className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[#004AC6] px-4 text-xs font-semibold text-white transition-opacity hover:opacity-95 disabled:opacity-50"
                      >
                        <span>{saving ? 'Saving…' : editingId == null ? 'Publish Offering' : 'Save Changes'}</span>
                      </button>
                    </div>
                  </form>
                )}
              </section>

              {/* Right: Published Offerings List (7 cols) */}
              <section className="flex flex-col gap-4 xl:col-span-7">
                <div className="flex items-center justify-between">
                  <h3 className="font-heading text-sm font-bold text-[#131B2E]">
                    Published Offerings ({offerings.length})
                  </h3>
                  <span className="text-xs text-[#434655]">Visible to residents</span>
                </div>

                {offerings.length === 0 ? (
                  <PortalEmptyState
                    icon="home_repair_service"
                    title="No service offerings yet"
                    description="Use the Add Offering form to publish your first service to community residents."
                  />
                ) : (
                  <div className="flex flex-col gap-3">
                    {offerings.map((offering) => (
                      <article
                        key={offering.id}
                        className="flex flex-col gap-3.5 rounded-xl border border-[#C3C6D7] bg-[#FAF8FF] p-5 shadow-xs"
                      >
                        <header className="flex flex-wrap items-start justify-between gap-3">
                          <div className="flex flex-col gap-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="rounded-full bg-[#EAEDFF] px-2.5 py-0.5 text-[11px] font-semibold text-[#004AC6]">
                                {offering.categoryName || 'Service category'}
                              </span>
                              <StatusBadge tone={offering.available ? 'success' : 'neutral'}>
                                {offering.available ? 'Available' : 'Paused'}
                              </StatusBadge>
                            </div>
                            <h4 className="mt-1 font-heading text-sm font-semibold text-[#131B2E]">{offering.title}</h4>
                          </div>
                          <div className="text-right">
                            <span className="font-heading text-sm font-bold text-[#131B2E] tabular-nums">
                              ₹{offering.basePrice}
                            </span>
                            <span className="block text-xs text-[#434655]">
                              {formatPricingUnit(offering.pricingUnit)}
                              {offering.estimatedDurationMinutes
                                ? ` · ${offering.estimatedDurationMinutes} mins`
                                : ''}
                            </span>
                          </div>
                        </header>

                        {offering.description ? (
                          <p className="text-xs leading-relaxed text-[#434655]">{offering.description}</p>
                        ) : null}

                        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-[#C3C6D7] pt-3">
                          <span className="text-xs text-[#434655]">
                            {offering.tags ? `Tags: ${offering.tags}` : `Offering #${offering.id}`}
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => editOffering(offering)}
                              className="inline-flex h-9 items-center justify-center rounded-lg border border-[#C3C6D7] bg-[#FFFFFF] px-3 text-xs font-semibold text-[#131B2E] hover:bg-[#F2F3FF]"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              disabled={deletingId === offering.id}
                              onClick={() => void deleteOffering(offering)}
                              className="inline-flex h-9 items-center justify-center rounded-lg bg-[#FFDAD6] px-3 text-xs font-semibold text-[#93000A] transition-colors hover:bg-[#BA1A1A] hover:text-white disabled:opacity-50"
                            >
                              {deletingId === offering.id ? 'Removing…' : 'Remove'}
                            </button>
                          </div>
                        </footer>
                      </article>
                    ))}
                  </div>
                )}
              </section>
            </div>
          ) : (
            <FeedbackBanner variant="warning">
              Your profile is awaiting community verification. Service offerings are disabled until the backend marks the provider verified.
            </FeedbackBanner>
          )}
        </>
      )}

      <NodControlPanel
        client={nodApi}
        appId={nodProfile.id}
        portalName={nodProfile.name}
        skillName={nodProfile.skill}
        defaultWorkflow={nodProfile.defaultWorkflows[0]}
        guardrails={nodProfile.guardrails}
      />

      <Modal
        open={Boolean(pendingDeleteOffering)}
        onClose={() => { if (!deletingId) setPendingDeleteOffering(null); }}
        title="Remove service offering"
        description={pendingDeleteOffering ? `Remove “${pendingDeleteOffering.title}” from your service catalog?` : undefined}
        size="sm"
        footer={
          <div className="flex justify-end gap-2">
            <button
              type="button"
              disabled={deletingId !== null}
              onClick={() => setPendingDeleteOffering(null)}
              className="inline-flex h-9 items-center justify-center rounded-lg border border-[#C3C6D7] bg-[#FFFFFF] px-3 text-xs font-semibold text-[#131B2E] hover:bg-[#F2F3FF]"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={deletingId !== null}
              onClick={() => void confirmDeleteOffering()}
              className="inline-flex h-9 items-center justify-center rounded-lg bg-[#BA1A1A] px-3 text-xs font-semibold text-white hover:bg-[#93000A] disabled:opacity-50"
            >
              Remove
            </button>
          </div>
        }
      >
        <p className="text-sm text-[#434655]">Residents will no longer see this offering when booking services.</p>
      </Modal>
    </div>
  );
}
