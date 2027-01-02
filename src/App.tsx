import { Fragment, useEffect, useRef, useState, type MouseEvent } from 'react';
import { getPortalAccessRule } from '@manacommunityapp/auth-sdk';
import { PortalAccessProvider } from '@manacommunityapp/auth-sdk/react';
import { createAnalyticsHubApi, createAuthApi, createMyAccessApi, createNodApi, createServiceProviderApi, listPortalNodModules, NOD_PORTAL_PROFILES, resolveNodModuleContext, ManaApiError, type ServiceProviderProfile, type StoredUser } from '@manacommunityapp/api-sdk';
import { AuthPanel, MyAccessView, NodModuleDrawerButton, PortalAnalyticsHubView } from '@manacommunityapp/ui-kit';
import { api, onUnauthorized } from './lib/api';
import { PortalShell, type PortalNavGroup, type PortalNavItem } from './components/PortalShell';
import { MaterialIcon, PortalErrorState, StatusBadge } from './components/PortalUi';
import ProviderWorkflowsPage from './ProviderWorkflowsPage';
import ServicesPage from './ServicesPage';
import WorkforcePage from './WorkforcePage';
import ProviderBillingAmcPage from './ProviderBillingAmcPage';
import ProviderInteriorsInstaHelpPage from './ProviderInteriorsInstaHelpPage';
import './index.css';

const portalName = 'Mana Service Provider Portal';
const portalId = 'service-provider' as const;
const workspaceLabel = 'service-provider workspace';
const auth = createAuthApi(api);
const myAccess = createMyAccessApi(api);
const analyticsApi = createAnalyticsHubApi(api);
const providerApi = createServiceProviderApi(api);
const nodApi = createNodApi(api);
const nodProfile = NOD_PORTAL_PROFILES[portalId];
const nodModules = listPortalNodModules(portalId);
const accessRule = getPortalAccessRule(portalId);

const navGroups: readonly PortalNavGroup[] = [
  {
    id: 'workspace',
    title: 'Workspace',
    items: [
      { id: 'overview', label: 'Overview', href: '/', icon: 'dashboard' },
      { id: 'services', label: 'Services', href: '/services', icon: 'home_repair_service' },
      { id: 'requests', label: 'Requests', href: '/requests', icon: 'inbox' },
      { id: 'technicians', label: 'Technicians & Workforce', href: '/workforce', icon: 'groups' },
      { id: 'work-orders', label: 'Work Orders', href: '/work-orders', icon: 'assignment' },
      { id: 'interiors', label: 'Interiors & Leads', href: '/interiors', icon: 'architecture' },
      { id: 'insta-help', label: 'Insta-Help Dispatch', href: '/insta-help', icon: 'bolt' },
      { id: 'invoices', label: 'Invoices & AMC', href: '/invoices', icon: 'receipt_long' },
      { id: 'analytics', label: 'Analytics Hub', href: '/analytics', icon: 'analytics' },
    ],
  },
];

const HEADER_META: Record<string, { title: string; subtitle: string }> = {
  overview: { title: 'Overview', subtitle: 'Workspace & account status' },
  services: { title: 'Services', subtitle: 'Provider profile & catalog offerings' },
  requests: { title: 'Requests', subtitle: 'Assigned resident & community requests' },
  technicians: { title: 'Technicians & Workforce', subtitle: 'Field staff, attendance & assignments' },
  'work-orders': { title: 'Work Orders', subtitle: 'Field schedules, progress & sign-off' },
  interiors: { title: 'Interiors & Leads', subtitle: 'Interior leads, site visits & studio credentials' },
  'insta-help': { title: 'Insta-Help Dispatch', subtitle: 'On-demand community bookings' },
  invoices: { title: 'Invoices & AMC', subtitle: 'Billing, service plans, parts & vendor orders' },
  analytics: { title: 'Analytics Hub', subtitle: 'Work order performance & workspace insights' },
};

type Session =
  | { status: 'loading' }
  | { status: 'signed-out' }
  | { status: 'ready'; user: StoredUser }
  | { status: 'error'; message: string };

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Something went wrong. Please try again.';
}

function AuthPageFrame({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col justify-between bg-[#F0F4FF] text-[#131B2E]">
      <header className="flex min-h-14 items-center justify-between border-b border-[#C3C6D7] bg-[#FFFFFF] px-4 py-2 lg:px-6">
        <div className="flex items-center gap-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#004AC6] font-heading text-sm font-bold text-white">
            M
          </div>
          <div>
            <span className="block font-heading text-sm font-semibold leading-tight text-[#131B2E]">Mana</span>
            <span className="text-xs text-[#434655]">Service Provider Portal</span>
          </div>
        </div>
      </header>
      <main className="flex flex-1 items-center justify-center p-4 sm:p-6">{children}</main>
      <footer className="border-t border-[#C3C6D7] bg-[#FAF8FF] px-6 py-4 text-center text-xs text-[#434655]">
        Mana Community Operations · Service Provider Portal
      </footer>
    </div>
  );
}

function Workspace({ user, onLogout, busy }: { user: StoredUser; onLogout(): void; busy: boolean }) {
  return (
    <PortalAccessProvider
      portal={portalId}
      subject={user}
      rule={accessRule}
      fallback={
        <AuthPageFrame>
          <section className="flex w-full max-w-[460px] flex-col items-center gap-4 rounded-2xl border border-[#C3C6D7] bg-[#FAF8FF] p-8 text-center shadow-xs">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#EAEDFF] text-[#004AC6]">
              <MaterialIcon name="progress_activity" className="animate-spin text-[24px]" />
            </div>
            <div className="flex flex-col gap-1">
              <h2 className="font-heading text-sm font-bold text-[#131B2E]">Verifying workspace access</h2>
              <p className="text-xs text-[#434655]">Checking your Service Provider Portal permissions.</p>
            </div>
          </section>
        </AuthPageFrame>
      }
      denied={(decision) => (
        <AuthPageFrame>
          <section className="flex w-full max-w-[540px] flex-col gap-5 rounded-2xl border border-[#C3C6D7] bg-[#FAF8FF] p-6 shadow-xs sm:p-8">
            <div className="flex items-start gap-3.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#FFDAD6] text-[#BA1A1A]">
                <MaterialIcon name="gpp_bad" className="text-[22px]" />
              </div>
              <div className="flex flex-col gap-1">
                <h1 className="font-heading text-base font-bold text-[#131B2E]">Provider portal access required</h1>
                <p className="text-xs leading-relaxed text-[#434655]">{decision.message}</p>
              </div>
            </div>
            <div className="flex flex-col gap-1.5 rounded-lg border border-[#C3C6D7] bg-[#F2F3FF] p-4">
              <span className="text-xs font-semibold text-[#131B2E]">Signed-in account</span>
              <span className="font-mono text-xs text-[#434655]">{user.email || user.fullName || String(user.userId)}</span>
            </div>
            {decision.reason === 'role_or_permission_required' ? <MyAccessView client={myAccess} /> : null}
            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={onLogout}
                disabled={busy}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-[#C3C6D7] bg-[#FFFFFF] px-4 text-xs font-semibold text-[#131B2E] transition-colors hover:bg-[#F2F3FF] disabled:opacity-50"
              >
                <MaterialIcon name="logout" className="text-[18px]" />
                <span>Sign Out</span>
              </button>
            </div>
          </section>
        </AuthPageFrame>
      )}
    >
      <ProviderWorkspace user={user} onLogout={onLogout} busy={busy} />
    </PortalAccessProvider>
  );
}

function ProviderWorkspace({ user, onLogout, busy }: { user: StoredUser; onLogout(): void; busy: boolean }) {
  const [profiles, setProfiles] = useState<ServiceProviderProfile[] | null>(null);
  const [selected, setSelected] = useState('');
  const storageKey = 'mana-provider-workspace:' + user.userId;
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    providerApi
      .getMyProfiles()
      .then((rows) => {
        if (!active) return;
        setProfiles(rows);
        let saved = '';
        try {
          saved = sessionStorage.getItem(storageKey) || '';
        } catch {
          /* workspace still works without storage */
        }
        const globalAllowed =
          user.communityId == null && (rows.length === 0 || (rows.length === 1 && rows[0].communityId == null));
        const savedAllowed =
          saved === 'global'
            ? globalAllowed
            : Boolean(
                saved &&
                  ((user.communityId != null && saved === String(user.communityId)) ||
                    rows.some((row) => row.communityId != null && String(row.communityId) === saved)),
              );
        if (savedAllowed) setSelected(saved);
        else if (user.communityId != null) setSelected(String(user.communityId));
        else if (rows.length === 0) setSelected('global');
        else if (rows.length === 1) setSelected(rows[0].communityId == null ? 'global' : String(rows[0].communityId));
      })
      .catch((cause: unknown) => {
        if (active) setError(errorMessage(cause));
      });
    return () => {
      active = false;
    };
  }, [storageKey, user.communityId]);

  const [pathname, setPathname] = useState(() => window.location.pathname);
  useEffect(() => {
    const sync = () => setPathname(window.location.pathname);
    window.addEventListener('popstate', sync);
    return () => window.removeEventListener('popstate', sync);
  }, []);

  function navigate(item: Pick<PortalNavItem, 'href'>) {
    if (!item.href) return;
    window.history.pushState(null, '', item.href);
    setPathname(item.href);
    window.scrollTo(0, 0);
  }

  // A plain click changes the page in place; opening a link in a new tab still works.
  function followLink(event: MouseEvent, href: string) {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    navigate({ href });
  }

  const activeItemId =
    pathname === '/analytics' || pathname.startsWith('/analytics/')
      ? 'analytics'
      : pathname === '/services'
        ? 'services'
        : pathname === '/requests'
          ? 'requests'
          : pathname === '/work-orders'
            ? 'work-orders'
            : pathname.startsWith('/interiors')
              ? 'interiors'
              : pathname === '/insta-help'
                ? 'insta-help'
                : pathname === '/workforce'
                  ? 'technicians'
                  : pathname === '/invoices'
                    ? 'invoices'
                    : 'overview';

  if (error) {
    return (
      <AuthPageFrame>
        <section className="flex w-full max-w-[480px] flex-col gap-5 rounded-2xl border border-[#C3C6D7] bg-[#FAF8FF] p-8 shadow-xs">
          <div className="flex items-start gap-3.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#FEF3C7] text-[#855300]">
              <MaterialIcon name="cloud_off" className="text-[22px]" />
            </div>
            <div className="flex flex-col gap-1">
              <h2 className="font-heading text-sm font-bold text-[#131B2E]">Could not load provider workspaces</h2>
              <p className="text-xs leading-relaxed text-[#434655]">{error}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <button
              type="button"
              onClick={onLogout}
              disabled={busy}
              className="inline-flex h-10 items-center justify-center rounded-lg border border-[#C3C6D7] bg-[#FFFFFF] px-4 text-xs font-semibold text-[#131B2E] hover:bg-[#F2F3FF] disabled:opacity-50"
            >
              Sign Out
            </button>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[#004AC6] px-4 text-xs font-semibold text-white hover:opacity-95"
            >
              <MaterialIcon name="refresh" className="text-[18px]" />
              <span>Retry Loading Workspaces</span>
            </button>
          </div>
        </section>
      </AuthPageFrame>
    );
  }

  if (profiles == null) {
    return (
      <AuthPageFrame>
        <section className="flex w-full max-w-[460px] flex-col items-center gap-4 rounded-2xl border border-[#C3C6D7] bg-[#FAF8FF] p-8 text-center shadow-xs">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#EAEDFF] text-[#004AC6]">
            <MaterialIcon name="progress_activity" className="animate-spin text-[24px]" />
          </div>
          <div className="flex flex-col gap-1">
            <h2 className="font-heading text-sm font-bold text-[#131B2E]">Loading provider workspaces</h2>
            <p className="text-xs text-[#434655]">Fetching your registered communities and provider profiles.</p>
          </div>
        </section>
      </AuthPageFrame>
    );
  }

  const options = profiles.flatMap((profile) =>
    profile.communityId == null
      ? []
      : [
          {
            value: String(profile.communityId),
            label: profile.communityName || 'Community #' + profile.communityId,
          },
        ],
  );
  if (user.communityId != null && !options.some((option) => option.value === String(user.communityId))) {
    options.unshift({ value: String(user.communityId), label: user.communityName || 'Community #' + user.communityId });
  }
  if (user.communityId == null && (profiles.length === 0 || (profiles.length === 1 && profiles[0].communityId == null))) {
    options.push({ value: 'global', label: 'Independent provider' });
  }

  const communityId = selected === 'global' || !selected ? undefined : Number(selected);
  const selectedProfile = selected
    ? profiles.find((profile) => (communityId == null ? profile.communityId == null : profile.communityId === communityId))
    : undefined;
  const hasSelectedWorkspace = Boolean(selected && options.some((option) => option.value === selected));
  const selectedLabel = options.find((option) => option.value === selected)?.label || 'Select workspace';
  const verificationStatus = selectedProfile?.verificationStatus;
  const isVerified = verificationStatus === 'VERIFIED';

  function handleWorkspaceChange(value: string) {
    setSelected(value);
    try {
      if (value) sessionStorage.setItem(storageKey, value);
      else sessionStorage.removeItem(storageKey);
    } catch {
      /* storage may be unavailable */
    }
  }

  const registrationRequired = (
    <section
      aria-label="Provider registration required"
      className="flex flex-col justify-between gap-4 rounded-xl border border-[#855300]/25 bg-[#FEF3C7] p-5 sm:flex-row sm:items-center"
    >
      <div className="flex items-start gap-3.5">
        <MaterialIcon name="pending_actions" className="mt-0.5 shrink-0 text-[24px] text-[#855300]" />
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-heading text-sm font-semibold text-[#684000]">Provider registration required</h2>
            <StatusBadge tone="warning" className="bg-[#FAF8FF]">
              Setup Required
            </StatusBadge>
          </div>
          <p className="text-xs leading-relaxed text-[#684000]">
            Register your profile in this workspace before viewing its requests, work orders, invoices, or plans.
          </p>
        </div>
      </div>
      <a
        href="/services"
        onClick={(event) => followLink(event, '/services')}
        className="inline-flex h-10 shrink-0 items-center justify-center rounded-lg border border-[#C3C6D7] bg-[#FAF8FF] px-4 text-xs font-semibold text-[#131B2E] transition-colors hover:bg-[#F2F3FF]"
      >
        Open Services
      </a>
    </section>
  );

  const headerMeta = HEADER_META[activeItemId] ?? HEADER_META.overview;

  return (
    <PortalShell
      portalName={portalName}
      pageTitle={headerMeta.title}
      pageSubtitle={headerMeta.subtitle}
      navGroups={navGroups}
      activeItemId={activeItemId}
      onNavigate={navigate}
      workspaceOptions={options}
      selectedWorkspace={selected}
      onWorkspaceChange={handleWorkspaceChange}
      selectedWorkspaceLabel={selectedLabel}
      userName={user.fullName || user.email || String(user.userId)}
      userEmail={user.email}
      userRoleLabel={isVerified ? 'Verified Provider' : user.role || 'Service Provider'}
      onLogout={onLogout}
      busy={busy}
    >
      <Fragment key={activeItemId}>
        {activeItemId === 'analytics' ? (
          <PortalAnalyticsHubView
            client={analyticsApi}
            pathname={pathname}
            onNavigate={(href) => setPathname(href)}
            title="Service Provider Analytics"
            description="Work order performance, fulfillment metrics, and personal workspace insights."
            filterModules={(list) => {
              const preferred = list.filter((m) => ['partner-workspace', 'home-services', 'interiors', 'my-work'].includes(m.key));
              return preferred.length > 0 ? preferred : list;
            }}
            resolveLink={(link) => {
              if (!link) return null;
              const p = link.split(/[?#]/, 1)[0].replace(/\/+$/, '') || '/';
              if (p === '/home-services' || p === '/home-services/admin' || p === '/daily-help' || p === '/pets' || p === '/vehicle-care') return '/services';
              if (p === '/home-services/requirements' || p === '/home-services/reviews') return '/requests';
              if (p === '/vendor-admin/work-orders' || p === '/home-services/reports') return '/work-orders';
              if (p.startsWith('/services/interiors')) return '/interiors';
              if (p.startsWith('/services/insta-help')) return '/insta-help';
              if (p === '/services/admin') return '/services';
              if (p === '/workforce' || p.startsWith('/staff')) return '/workforce';
              if (p === '/finance' || p === '/payments' || p === '/bookings') return '/invoices';
              return null;
            }}
          />
        ) : activeItemId === 'technicians' ? (
          <WorkforcePage />
        ) : !hasSelectedWorkspace ? (
          <PortalErrorState
            title="Select a provider workspace"
            message="Choose one of your registered community workspaces from the workspace selector in the header to continue."
          />
        ) : activeItemId === 'interiors' ? (
          <ProviderInteriorsInstaHelpPage initialTab="interiors" hasProviderProfile={Boolean(selectedProfile)} providerId={selectedProfile?.id} communityId={selectedProfile?.communityId ?? user.communityId} />
        ) : activeItemId === 'insta-help' ? (
          <ProviderInteriorsInstaHelpPage initialTab="insta-help" hasProviderProfile={Boolean(selectedProfile)} />
        ) : activeItemId === 'invoices' ? (
          selectedProfile ? (
            <ProviderBillingAmcPage key={selectedProfile.id} providerId={selectedProfile.id} />
          ) : (
            registrationRequired
          )
        ) : activeItemId === 'services' ? (
          <ServicesPage
            key={selected}
            communityId={communityId}
            canViewCatalog={user.permissions?.includes('View Service Catalog') ?? false}
            onRegistered={(created) =>
              setProfiles((current) => [...(current ?? []).filter((profile) => profile.id !== created.id), created])
            }
          />
        ) : activeItemId === 'requests' || activeItemId === 'work-orders' ? (
          selectedProfile ? (
            <ProviderWorkflowsPage
              key={selected + activeItemId}
              view={activeItemId}
              communityId={communityId}
              allowed={
                user.permissions?.includes(activeItemId === 'requests' ? 'View Service Requests' : 'View Work Orders') ??
                false
              }
            />
          ) : (
            registrationRequired
          )
        ) : (
          <div className="flex flex-col gap-5">
            {/* Overview Header + Primary CTA */}
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-col gap-1">
                <h2 className="font-heading text-xl font-bold tracking-tight text-[#131B2E]">{selectedLabel}</h2>
                <p className="text-xs text-[#434655]">
                  {selectedProfile
                    ? isVerified
                      ? 'Your provider account is verified in this workspace. Manage offerings, assigned requests, and active work orders.'
                      : 'Your provider profile is submitted and awaiting community verification before services can be published.'
                    : 'Complete your provider registration in this community workspace before publishing services or receiving requests.'}
                </p>
              </div>
              <a
                href="/services"
                onClick={(event) => followLink(event, '/services')}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[#004AC6] px-4 text-xs font-semibold text-white transition-opacity hover:opacity-95"
              >
                <MaterialIcon name={selectedProfile ? 'home_repair_service' : 'person_add'} className="text-[18px]" />
                <span>{selectedProfile ? 'Manage Service Catalog' : 'Register Provider Profile'}</span>
              </a>
            </div>

            {/* Setup / Verification Banner */}
            {!selectedProfile ? (
              <section
                aria-label="Verification status"
                className="flex flex-col justify-between gap-4 rounded-xl border border-[#855300]/25 bg-[#FEF3C7] p-5 sm:flex-row sm:items-center"
              >
                <div className="flex items-start gap-3.5">
                  <MaterialIcon name="pending_actions" className="mt-0.5 shrink-0 text-[24px] text-[#855300]" />
                  <div className="flex flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-heading text-sm font-semibold text-[#684000]">Provider profile not registered</h3>
                      <StatusBadge tone="warning" className="bg-[#FAF8FF]">
                        Setup Required
                      </StatusBadge>
                    </div>
                    <p className="text-xs leading-relaxed text-[#684000]">
                      Provider profiles are scoped per community. Submit your business details on the Services page so community admins can verify your account.
                    </p>
                  </div>
                </div>
                <a
                  href="/services"
                  onClick={(event) => followLink(event, '/services')}
                  className="inline-flex h-10 shrink-0 items-center justify-center rounded-lg border border-[#C3C6D7] bg-[#FAF8FF] px-4 text-xs font-semibold text-[#131B2E] transition-colors hover:bg-[#F2F3FF]"
                >
                  Go to Registration
                </a>
              </section>
            ) : !isVerified ? (
              <section
                aria-label="Verification status"
                className="flex flex-col justify-between gap-4 rounded-xl border border-[#855300]/25 bg-[#FEF3C7] p-5 sm:flex-row sm:items-center"
              >
                <div className="flex items-start gap-3.5">
                  <MaterialIcon name="hourglass_top" className="mt-0.5 shrink-0 text-[24px] text-[#855300]" />
                  <div className="flex flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-heading text-sm font-semibold text-[#684000]">
                        {selectedProfile.businessName || 'Provider profile'} submitted
                      </h3>
                      <StatusBadge tone="warning" className="bg-[#FAF8FF]">
                        {verificationStatus ? verificationStatus.replaceAll('_', ' ') : 'Pending Review'}
                      </StatusBadge>
                    </div>
                    <p className="text-xs leading-relaxed text-[#684000]">
                      Your profile is under review by the community team. Catalog publishing unlocks once verified.
                    </p>
                  </div>
                </div>
                <a
                  href="/services"
                  onClick={(event) => followLink(event, '/services')}
                  className="inline-flex h-10 shrink-0 items-center justify-center rounded-lg border border-[#C3C6D7] bg-[#FAF8FF] px-4 text-xs font-semibold text-[#131B2E] transition-colors hover:bg-[#F2F3FF]"
                >
                  View Profile
                </a>
              </section>
            ) : null}

            {/* Workspace & Account Summary Cards */}
            <section aria-label="Workspace and account summary" className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <article className="flex h-full flex-col justify-between gap-3 rounded-xl border border-[#C3C6D7] bg-[#FAF8FF] p-5 shadow-xs">
                <header className="flex items-start justify-between gap-3">
                  <div>
                    <span className="text-xs font-medium text-[#434655]">Selected Workspace</span>
                    <h3 className="mt-1 font-heading text-sm font-semibold text-[#131B2E]">{selectedLabel}</h3>
                  </div>
                  <MaterialIcon name="apartment" className="text-[22px] text-[#004AC6]" />
                </header>
                <p className="text-xs text-[#434655]">
                  {communityId == null ? 'Independent provider workspace' : `Community workspace · #${communityId}`}
                </p>
              </article>

              <article className="flex h-full flex-col justify-between gap-3 rounded-xl border border-[#C3C6D7] bg-[#FAF8FF] p-5 shadow-xs">
                <header className="flex items-start justify-between gap-3">
                  <div>
                    <span className="text-xs font-medium text-[#434655]">Provider Verification</span>
                    <h3 className="mt-1 font-heading text-sm font-semibold text-[#131B2E]">
                      {verificationStatus ? verificationStatus.replaceAll('_', ' ') : 'Not Registered'}
                    </h3>
                  </div>
                  <MaterialIcon
                    name="verified_user"
                    className={isVerified ? 'text-[22px] text-[#006247]' : 'text-[22px] text-[#855300]'}
                  />
                </header>
                <p className="text-xs text-[#434655]">
                  {isVerified
                    ? `${selectedProfile?.businessName || 'Provider profile'} · Verified session`
                    : selectedProfile
                      ? 'Awaiting community verification'
                      : 'Next step: Submit provider type, phone, and bio'}
                </p>
              </article>

              <article className="flex h-full flex-col justify-between gap-3 rounded-xl border border-[#C3C6D7] bg-[#FAF8FF] p-5 shadow-xs">
                <header className="flex items-start justify-between gap-3">
                  <div>
                    <span className="text-xs font-medium text-[#434655]">Portal Account</span>
                    <h3 className="mt-1 font-heading text-sm font-semibold text-[#131B2E]">
                      {user.fullName || user.email || user.userId}
                    </h3>
                  </div>
                  <MaterialIcon name="badge" className="text-[22px] text-[#0E7490]" />
                </header>
                <p className="truncate font-mono text-xs text-[#434655]">{user.email || `User #${user.userId}`}</p>
              </article>
            </section>

            {/* Where to start shortcuts */}
            <section aria-label="Portal shortcuts" className="flex flex-col gap-3">
              <h3 className="font-heading text-sm font-bold text-[#131B2E]">Where to start</h3>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <a
                  href="/services"
                  onClick={(event) => followLink(event, '/services')}
                  className="group flex h-full flex-col justify-between gap-4 rounded-xl border border-[#C3C6D7] bg-[#FAF8FF] p-5 shadow-xs transition-colors hover:border-[#004AC6]"
                >
                  <header className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#EAEDFF] text-[#004AC6]">
                        <MaterialIcon name="home_repair_service" className="text-[20px]" />
                      </div>
                      <div>
                        <h4 className="font-heading text-sm font-semibold text-[#131B2E] group-hover:text-[#004AC6]">
                          Services
                        </h4>
                        <span className={isVerified ? 'text-xs font-medium text-[#006247]' : 'text-xs font-medium text-[#855300]'}>
                          {isVerified ? 'Catalog active' : selectedProfile ? 'Pending verification' : 'Action needed'}
                        </span>
                      </div>
                    </div>
                    <MaterialIcon
                      name="arrow_forward"
                      className="text-[20px] text-[#434655] transition-colors group-hover:text-[#004AC6]"
                    />
                  </header>
                  <p className="text-xs leading-relaxed text-[#434655]">
                    {selectedProfile
                      ? `Manage service offerings, base pricing, and availability for ${selectedLabel}.`
                      : `Register your provider profile for ${selectedLabel} and prepare your service offerings.`}
                  </p>
                </a>

                <a
                  href="/requests"
                  onClick={(event) => followLink(event, '/requests')}
                  className="group flex h-full flex-col justify-between gap-4 rounded-xl border border-[#C3C6D7] bg-[#FAF8FF] p-5 shadow-xs transition-colors hover:border-[#004AC6]"
                >
                  <header className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#EAEDFF] text-[#434655] group-hover:text-[#004AC6]">
                        <MaterialIcon name="inbox" className="text-[20px]" />
                      </div>
                      <div>
                        <h4 className="font-heading text-sm font-semibold text-[#131B2E] group-hover:text-[#004AC6]">
                          Requests
                        </h4>
                        <span className="text-xs font-medium text-[#434655]">
                          {selectedProfile ? 'Open assigned queue' : 'Registration required'}
                        </span>
                      </div>
                    </div>
                    <MaterialIcon
                      name="arrow_forward"
                      className="text-[20px] text-[#434655] transition-colors group-hover:text-[#004AC6]"
                    />
                  </header>
                  <p className="text-xs leading-relaxed text-[#434655]">
                    Review assigned community service requests, check preferred slots, and accept or decline jobs.
                  </p>
                </a>

                <a
                  href="/work-orders"
                  onClick={(event) => followLink(event, '/work-orders')}
                  className="group flex h-full flex-col justify-between gap-4 rounded-xl border border-[#C3C6D7] bg-[#FAF8FF] p-5 shadow-xs transition-colors hover:border-[#004AC6]"
                >
                  <header className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#EAEDFF] text-[#434655] group-hover:text-[#004AC6]">
                        <MaterialIcon name="assignment" className="text-[20px]" />
                      </div>
                      <div>
                        <h4 className="font-heading text-sm font-semibold text-[#131B2E] group-hover:text-[#004AC6]">
                          Work Orders
                        </h4>
                        <span className="text-xs font-medium text-[#434655]">
                          {selectedProfile ? 'Track active jobs' : 'Registration required'}
                        </span>
                      </div>
                    </div>
                    <MaterialIcon
                      name="arrow_forward"
                      className="text-[20px] text-[#434655] transition-colors group-hover:text-[#004AC6]"
                    />
                  </header>
                  <p className="text-xs leading-relaxed text-[#434655]">
                    Update field schedules, checklists, materials used, and resident sign-off status.
                  </p>
                </a>
              </div>
            </section>
          </div>
        )}
      </Fragment>
      <NodModuleDrawerButton
        variant="floating"
        client={nodApi}
        appId={nodProfile.id}
        portalName={nodProfile.name}
        skillName={nodProfile.skill}
        activeModule={resolveNodModuleContext(portalId, pathname)}
        modules={nodModules}
        reviewerName={user.fullName || user.email}
        guardrails={nodProfile.guardrails}
      />
    </PortalShell>
  );
}

export default function App() {
  const [session, setSession] = useState<Session>({ status: 'loading' });
  const [sessionNotice, setSessionNotice] = useState('');
  const sessionStatusRef = useRef<Session['status']>('loading');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    sessionStatusRef.current = session.status;
  }, [session.status]);

  useEffect(() => {
    return onUnauthorized(() => {
      if (sessionStatusRef.current !== 'ready') return;
      sessionStatusRef.current = 'signed-out';
      setSessionNotice('Your session expired. Please sign in again.');
      setSession({ status: 'signed-out' });
    });
  }, []);

  useEffect(() => {
    let active = true;
    auth
      .getMe()
      .then((user) => {
        if (active) setSession({ status: 'ready', user });
      })
      .catch((cause: unknown) => {
        if (!active) return;
        if (cause instanceof ManaApiError && cause.status === 401) setSession({ status: 'signed-out' });
        else setSession({ status: 'error', message: errorMessage(cause) });
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleLogout() {
    setBusy(true);
    try {
      await auth.logout();
    } catch {
      /* clear the local view if the server session expired */
    }
    setSessionNotice('');
    setSession({ status: 'signed-out' });
    setBusy(false);
  }

  if (session.status === 'loading') {
    return (
      <AuthPageFrame>
        <section className="flex w-full max-w-[460px] flex-col items-center gap-4 rounded-2xl border border-[#C3C6D7] bg-[#FAF8FF] p-8 text-center shadow-xs">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#EAEDFF] text-[#004AC6]">
            <MaterialIcon name="progress_activity" className="animate-spin text-[24px]" />
          </div>
          <div className="flex flex-col gap-1">
            <h1 className="font-heading text-sm font-bold text-[#131B2E]">Checking your Mana session</h1>
            <p className="text-xs text-[#434655]">
              Verifying account credentials and loading your assigned provider workspaces.
            </p>
          </div>
          <div className="flex w-full flex-col gap-2 pt-2">
            <div className="mx-auto h-3 w-3/4 animate-pulse rounded bg-[#EAEDFF]" />
            <div className="mx-auto h-3 w-1/2 animate-pulse rounded bg-[#EAEDFF]" />
          </div>
        </section>
      </AuthPageFrame>
    );
  }

  if (session.status === 'error') {
    return (
      <AuthPageFrame>
        <div className="w-full max-w-[500px]">
          <PortalErrorState
            title="Could not verify your session"
            message={session.message}
            onRetry={() => window.location.reload()}
            retryLabel="Try again"
          />
        </div>
      </AuthPageFrame>
    );
  }

  if (session.status === 'signed-out') {
    return (
      <AuthPageFrame>
        <div className="w-full max-w-[480px]">
          <AuthPanel
            description={`Use your Mana account to open the ${workspaceLabel}.`}
            auth={auth}
            signUpNote="New accounts start as standard Mana members. After signing in, submit an access request or ask your administrator for service provider access."
            notice={sessionNotice || undefined}
            onAuthenticated={async () => {
              setSessionNotice('');
              setSession({ status: 'ready', user: await auth.getMe() });
            }}
          />
        </div>
      </AuthPageFrame>
    );
  }

  return <Workspace user={session.user} onLogout={() => void handleLogout()} busy={busy} />;
}
