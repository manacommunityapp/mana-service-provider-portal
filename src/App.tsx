import { AppShell, Badge, Card, CardContent, PageHeader, StatCard } from '@mana/ui-kit';
import './index.css';

const portalName = 'Mana Service Provider Portal';
const navItems = ["Services","Requests","Technicians","Work Orders","Invoices"];

export default function App() {
  return (
    <AppShell
      brand={<span className="text-emerald-700">Mana</span>}
      portalName={portalName}
      activeItemId="overview"
      navGroups={[{ id: 'main', title: 'Workspace', items: [{ id: 'overview', label: 'Overview', href: '/' }, ...navItems.map((label) => ({ id: label, label, href: '#' }))] }]}
      headerActions={<Badge variant="secondary">Foundation</Badge>}
    >
      <PageHeader title={portalName} description="Portal foundation is ready for route-by-route extraction." />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Portal" value="service-provider" />
        <StatCard label="Shared backend" value="API SDK ready" />
        <StatCard label="Access control" value="Auth SDK ready" />
        <StatCard label="Design system" value="UI kit ready" />
      </div>
      <Card className="mt-6"><CardContent className="pt-6">
        <p className="text-sm text-slate-600">This is a clean application shell. Import existing pages only after their routes, API calls, guards, permissions, and tenant context are documented in the extraction map.</p>
      </CardContent></Card>
    </AppShell>
  );
}
