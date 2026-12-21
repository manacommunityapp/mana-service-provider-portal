import { useEffect, useState, type FormEvent } from 'react';
import { getPortalAccessRule } from '@manacommunityapp/auth-sdk';
import { PortalAccessProvider } from '@manacommunityapp/auth-sdk/react';
import { createAuthApi, ManaApiError, type StoredUser } from '@manacommunityapp/api-sdk';
import { AppShell, Badge, Button, Card, CardContent, Input, PageHeader, Spinner, StatCard } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';
import ProviderWorkflowsPage from './ProviderWorkflowsPage';
import ServicesPage from './ServicesPage';
import './index.css';

const portalName = 'Mana Service Provider Portal';
const portalId = 'service-provider' as const;
const workspaceLabel = 'service-provider workspace';
const auth = createAuthApi(api);
const accessRule = getPortalAccessRule(portalId);
const navGroups = [{ id: 'workspace', title: 'Workspace', items: [
  { id: 'overview', label: 'Overview', href: '/' },
  { id: 'services', label: 'Services', href: '/services' },
  { id: 'requests', label: 'Requests', href: '/requests' },
  { id: 'technicians', label: 'Technicians', disabled: true },
  { id: 'work-orders', label: 'Work Orders', href: '/work-orders' },
  { id: 'invoices', label: 'Invoices', disabled: true },
] }];
type Session = { status: 'loading' } | { status: 'signed-out' } | { status: 'ready'; user: StoredUser } | { status: 'error'; message: string };
function errorMessage(error: unknown): string { return error instanceof Error ? error.message : 'Something went wrong. Please try again.'; }

function Workspace({ user, onLogout, busy }: { user: StoredUser; onLogout(): void; busy: boolean }) {
  const pathname = window.location.pathname;
  const activeItemId = pathname === '/services' ? 'services' : pathname === '/requests' ? 'requests' : pathname === '/work-orders' ? 'work-orders' : 'overview';
  return (
    <PortalAccessProvider
      portal={portalId}
      subject={user}
      rule={accessRule}
      fallback={<main className="grid min-h-screen place-items-center"><Spinner label="Verifying workspace access" /></main>}
      denied={(decision) => <main className="mx-auto grid min-h-screen max-w-xl place-items-center p-6"><Card><CardContent className="p-6"><PageHeader title="Workspace unavailable" description={decision.message} /></CardContent></Card></main>}
    >
      <AppShell
        brand={<span className="font-bold text-emerald-700">Mana</span>}
        portalName={portalName}
        activeItemId={activeItemId}
        navGroups={navGroups}
        headerActions={<div className="flex items-center gap-3"><Badge variant="success">{workspaceLabel} access verified</Badge><Button variant="outline" size="sm" onClick={onLogout} disabled={busy}>Sign out</Button></div>}
      >
        {activeItemId === 'services' ? <ServicesPage communityId={user.communityId} canViewCatalog={user.permissions?.includes('View Service Catalog') ?? false} /> : activeItemId === 'requests' ? <ProviderWorkflowsPage view="requests" communityId={user.communityId} allowed={user.permissions?.includes('View Service Requests') ?? false} /> : activeItemId === 'work-orders' ? <ProviderWorkflowsPage view="work-orders" communityId={user.communityId} allowed={user.permissions?.includes('View Work Orders') ?? false} /> : <>
          <PageHeader title={portalName} description={`Workspace for authorised ${workspaceLabel} accounts.`} />
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Account" value={user.fullName || user.email || user.userId} />
            <StatCard label="Workspace" value={workspaceLabel} />
            <StatCard label="Authentication" value="Verified session" />
            <StatCard label="Provider workflows" value="Requests and work orders" />
          </div>
          <Card className="mt-6"><CardContent className="space-y-2 p-6">
            <h2 className="font-semibold">Provider workspace</h2>
            <p className="text-sm text-slate-600">Assigned requests and work orders are loaded from the authenticated provider account. The backend validates ownership and work-order status transitions.</p>
          </CardContent></Card>
        </>}
      </AppShell>
    </PortalAccessProvider>
  );
}

export default function App() {
  const [session, setSession] = useState<Session>({ status: 'loading' });
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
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
    setSession({ status: 'signed-out' }); setBusy(false);
  }
  if (session.status === 'loading') return <main className="grid min-h-screen place-items-center"><Spinner label="Checking your Mana session" /></main>;
  if (session.status === 'error') return <main className="mx-auto grid min-h-screen max-w-xl place-items-center p-6"><Card><CardContent className="space-y-4 p-6"><PageHeader title="Could not verify your session" description={session.message} /><Button onClick={() => window.location.reload()}>Try again</Button></CardContent></Card></main>;
  if (session.status === 'signed-out') return <main className="mx-auto grid min-h-screen max-w-md place-items-center p-6"><Card className="w-full"><CardContent className="space-y-5 p-6">
    <PageHeader title="Sign in to Mana" description={`Use your Mana account to open the ${workspaceLabel}.`} />
    <form className="space-y-4" onSubmit={handleLogin}>
      <label className="block space-y-1.5 text-sm font-medium">Email or mobile number<Input autoComplete="username" required value={identifier} onChange={(event) => setIdentifier(event.target.value)} /></label>
      <label className="block space-y-1.5 text-sm font-medium">Password<Input type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} /></label>
      {error ? <p role="alert" className="text-sm text-red-700">{error}</p> : null}
      <Button type="submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</Button>
    </form>
  </CardContent></Card></main>;
  return <Workspace user={session.user} onLogout={() => void handleLogout()} busy={busy} />;
}
