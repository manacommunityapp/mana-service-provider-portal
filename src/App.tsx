import { Fragment, useEffect, useRef, useState, type FormEvent, type MouseEvent } from 'react';
import { getPortalAccessRule } from '@manacommunityapp/auth-sdk';
import { PortalAccessProvider } from '@manacommunityapp/auth-sdk/react';
import { createAnalyticsHubApi, createAuthApi, createMyAccessApi, createServiceProviderApi, ManaApiError, type ServiceProviderProfile, type StoredUser } from '@manacommunityapp/api-sdk';
import { AppShell, AuthPanel, Button, Card, CardContent, MyAccessView, NotificationBanner, PageHeader, PortalAnalyticsHubView, Spinner, StatCard, UserProfileMenu } from '@manacommunityapp/ui-kit';
import { api, onUnauthorized } from './lib/api';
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
const accessRule = getPortalAccessRule(portalId);
const navGroups = [{ id: 'workspace', title: 'Workspace', items: [
  { id: 'overview', label: 'Overview', href: '/' },
  { id: 'services', label: 'Services', href: '/services' },
  { id: 'requests', label: 'Requests', href: '/requests' },
  { id: 'technicians', label: 'Technicians & Workforce', href: '/workforce' },
  { id: 'work-orders', label: 'Work Orders', href: '/work-orders' },
  { id: 'interiors', label: 'Interiors & Leads', href: '/interiors' },
  { id: 'insta-help', label: 'Insta-Help Dispatch', href: '/insta-help' },
  { id: 'invoices', label: 'Invoices & AMC', href: '/invoices' },
  { id: 'analytics', label: 'Analytics Hub', href: '/analytics' },
] }];
type Session = { status: 'loading' } | { status: 'signed-out' } | { status: 'ready'; user: StoredUser } | { status: 'error'; message: string };
function errorMessage(error: unknown): string { return error instanceof Error ? error.message : 'Something went wrong. Please try again.'; }

function Workspace({ user, onLogout, busy }: { user: StoredUser; onLogout(): void; busy: boolean }) {
  return (
    <PortalAccessProvider
      portal={portalId}
      subject={user}
      rule={accessRule}
      fallback={<main className="grid min-h-screen place-items-center"><Spinner label="Verifying workspace access" /></main>}
      denied={(decision) => <main className="mx-auto grid min-h-screen max-w-xl place-items-center p-6"><Card><CardContent className="space-y-4 p-6"><PageHeader title="Workspace unavailable" description={decision.message} />{decision.reason === 'role_or_permission_required' ? <MyAccessView client={myAccess} /> : null}<Button variant="outline" onClick={onLogout} disabled={busy}>Sign out</Button></CardContent></Card></main>}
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
    providerApi.getMyProfiles().then((rows) => {
      if (!active) return;
      setProfiles(rows);
      let saved = '';
      try { saved = sessionStorage.getItem(storageKey) || ''; } catch { /* workspace still works without storage */ }
      const globalAllowed = user.communityId == null && (rows.length === 0 || (rows.length === 1 && rows[0].communityId == null));
      const savedAllowed = saved === 'global' ? globalAllowed : Boolean(saved && (
        (user.communityId != null && saved === String(user.communityId)) ||
        rows.some((row) => row.communityId != null && String(row.communityId) === saved)
      ));
      if (savedAllowed) setSelected(saved);
      else if (user.communityId != null) setSelected(String(user.communityId));
      else if (rows.length === 0) setSelected('global');
      else if (rows.length === 1) setSelected(rows[0].communityId == null ? 'global' : String(rows[0].communityId));
    }).catch((cause: unknown) => { if (active) setError(errorMessage(cause)); });
    return () => { active = false; };
  }, [storageKey, user.communityId]);

  const [pathname, setPathname] = useState(() => window.location.pathname);
  useEffect(() => {
    const sync = () => setPathname(window.location.pathname);
    window.addEventListener('popstate', sync);
    return () => window.removeEventListener('popstate', sync);
  }, []);
  function navigate(item: { href?: string }) {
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
  const activeItemId = pathname === '/analytics' || pathname.startsWith('/analytics/') ? 'analytics' : pathname === '/services' ? 'services' : pathname === '/requests' ? 'requests' : pathname === '/work-orders' ? 'work-orders' : pathname.startsWith('/interiors') ? 'interiors' : pathname === '/insta-help' ? 'insta-help' : pathname === '/workforce' ? 'technicians' : pathname === '/invoices' ? 'invoices' : 'overview';

  if (error) return <main className="mx-auto grid min-h-screen max-w-xl place-items-center p-6"><Card><CardContent className="space-y-4 p-6"><PageHeader title="Could not load provider workspaces" description={error} /><Button variant="outline" onClick={() => window.location.reload()}>Retry</Button><Button variant="outline" onClick={onLogout} disabled={busy}>Sign out</Button></CardContent></Card></main>;
  if (profiles == null) return <main className="grid min-h-screen place-items-center"><Spinner label="Loading provider workspaces" /></main>;

  const options = profiles.flatMap((profile) => profile.communityId == null ? [] : [{
    value: String(profile.communityId),
    label: profile.communityName || 'Community #' + profile.communityId,
  }]);
  if (user.communityId != null && !options.some((option) => option.value === String(user.communityId))) {
    options.unshift({ value: String(user.communityId), label: user.communityName || 'Community #' + user.communityId });
  }
  if (user.communityId == null && (profiles.length === 0 || (profiles.length === 1 && profiles[0].communityId == null))) {
    options.push({ value: 'global', label: 'Independent provider' });
  }

  const communityId = selected === 'global' || !selected ? undefined : Number(selected);
  const selectedProfile = selected ? profiles.find((profile) => communityId == null ? profile.communityId == null : profile.communityId === communityId) : undefined;
  const hasSelectedWorkspace = Boolean(selected && options.some((option) => option.value === selected));
  const selectedLabel = options.find((option) => option.value === selected)?.label || 'Select workspace';

  const registrationRequired = <Card><CardContent className="space-y-3 p-5"><PageHeader title="Provider registration required" description="Register your profile in this workspace before viewing its requests, work orders, invoices or plans." /><a className="text-sm font-medium text-emerald-700 underline" href="/services" onClick={(event) => followLink(event, '/services')}>Open services</a></CardContent></Card>;

  return (
    <AppShell
      brand={<span className="font-bold tracking-tight text-white">Mana</span>}
      portalName={portalName}
      sidebarVariant="brand"
      activeItemId={activeItemId}
      onNavigate={navigate}
      navGroups={navGroups}
      headerActions={
        <label className="text-sm">Workspace
          <select className="ml-2 max-w-48 rounded-lg border border-slate-300 bg-white p-2" value={selected} onChange={(event) => {
            const value = event.target.value;
            setSelected(value);
            try {
              if (value) sessionStorage.setItem(storageKey, value);
              else sessionStorage.removeItem(storageKey);
            } catch { /* storage may be unavailable */ }
          }}>
            <option value="">Select workspace</option>
            {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        </label>
      }
      userMenu={
        <UserProfileMenu
          name={user.fullName || user.email || String(user.userId)}
          email={user.email}
          roleLabel={user.role || 'Service Provider'}
          contextLabel={selectedLabel}
          onLogout={onLogout}
          busy={busy}
        />
      }
    >
      <Fragment key={activeItemId}>
      {activeItemId === 'analytics' ? <PortalAnalyticsHubView client={analyticsApi} pathname={pathname} onNavigate={(href) => setPathname(href)} title="Service Provider Analytics" description="Work order performance, fulfillment metrics, and personal workspace insights." /> : activeItemId === 'technicians' ? <WorkforcePage /> : activeItemId === 'interiors' ? <ProviderInteriorsInstaHelpPage initialTab="interiors" hasProviderProfile={Boolean(selectedProfile)} /> : activeItemId === 'insta-help' ? <ProviderInteriorsInstaHelpPage initialTab="insta-help" hasProviderProfile={Boolean(selectedProfile)} /> : activeItemId === 'invoices' ? selectedProfile ? <ProviderBillingAmcPage key={selectedProfile.id} providerId={selectedProfile.id} /> : registrationRequired : !hasSelectedWorkspace ? <PageHeader title="Select a provider workspace" description="Choose one of your registered community workspaces to continue." /> :
        activeItemId === 'services' ? <ServicesPage key={selected} communityId={communityId} canViewCatalog={user.permissions?.includes('View Service Catalog') ?? false} onRegistered={(created) => setProfiles((current) => [...(current ?? []).filter((profile) => profile.id !== created.id), created])} /> :
        activeItemId === 'requests' || activeItemId === 'work-orders' ? selectedProfile
          ? <ProviderWorkflowsPage key={selected + activeItemId} view={activeItemId} communityId={communityId} allowed={user.permissions?.includes(activeItemId === 'requests' ? 'View Service Requests' : 'View Work Orders') ?? false} />
          : registrationRequired
        : <>
          <PageHeader title={portalName} description={selectedLabel} />
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Account" value={user.fullName || user.email || user.userId} />
            <StatCard label="Workspace" value={selectedLabel} />
            <StatCard label="Authentication" value="Verified session" />
            <StatCard label="Provider status" value={selectedProfile?.verificationStatus || 'Registration required'} />
          </div>
          <Card className="mt-6"><CardContent className="space-y-2 p-6">
            <h2 className="font-semibold">Provider workspace</h2>
            <p className="text-sm text-slate-600">Services, requests and work orders use the chosen provider community. Choose another registered workspace from the header.</p>
          </CardContent></Card>
        </>}
      </Fragment>
    </AppShell>
  );
}
export default function App() {
  const [session, setSession] = useState<Session>({ status: 'loading' });
  const [sessionNotice, setSessionNotice] = useState('');
  const sessionStatusRef = useRef<Session['status']>('loading');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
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
    auth.getMe().then((user) => { if (active) setSession({ status: 'ready', user }); })
      .catch((cause: unknown) => {
        if (!active) return;
        if (cause instanceof ManaApiError && cause.status === 401) setSession({ status: 'signed-out' });
        else setSession({ status: 'error', message: errorMessage(cause) });
      });
    return () => { active = false; };
  }, []);
  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError('');
    try {
      await auth.login({ identifier: identifier.trim(), password });
      setPassword('');
      setSession({ status: 'ready', user: await auth.getMe() });
    } catch (cause) { setError(errorMessage(cause)); }
    finally { setBusy(false); }
  }
  async function handleLogout() {
    setBusy(true);
    try { await auth.logout(); } catch { /* clear the local view if the server session expired */ }
    setSessionNotice('');
    setSession({ status: 'signed-out' }); setBusy(false);
  }
  if (session.status === 'loading') return <main className="grid min-h-screen place-items-center"><Spinner label="Checking your Mana session" /></main>;
  if (session.status === 'error') return <main className="mx-auto grid min-h-screen max-w-xl place-items-center p-6"><Card><CardContent className="space-y-4 p-6"><PageHeader title="Could not verify your session" description={session.message} /><Button onClick={() => window.location.reload()}>Try again</Button></CardContent></Card></main>;
  if (session.status === 'signed-out') return (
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
  );
  return <Workspace user={session.user} onLogout={() => void handleLogout()} busy={busy} />;
}
