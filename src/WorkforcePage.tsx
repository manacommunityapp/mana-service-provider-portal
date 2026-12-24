import { useEffect, useState } from 'react';
import { createWorkforceApi } from '@manacommunityapp/api-sdk';
import { WorkforceSummaryView } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';

const wf = createWorkforceApi(api);

export default function WorkforcePage() {
  const [state, setState] = useState<Awaited<ReturnType<typeof wf.getOrgSnapshot>> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    wf.getOrgSnapshot('MANA_HOMES')
      .then(setState)
      .catch((cause) => setError(cause instanceof Error ? cause.message : 'Could not load technician workforce.'))
      .finally(() => setLoading(false));
  }, []);

  return (
    <WorkforceSummaryView
      title="Technicians & Workforce"
      description="Home services technicians, attendance status, and MANA_HOMES job assignments."
      organizationName={state?.org?.organizationName}
      totalEmployees={state?.dashboard?.totalEmployees}
      activeEmployees={state?.dashboard?.activeEmployees}
      presentToday={state?.dashboard?.presentToday}
      pendingLeaves={state?.dashboard?.pendingLeaveRequests}
      employees={state?.employees ?? []}
      assignments={state?.assignments ?? []}
      loading={loading}
      error={error}
    />
  );
}
