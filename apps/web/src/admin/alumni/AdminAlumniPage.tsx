import { useSearchParams } from 'react-router-dom';
import { Page, Tabs } from '../kit';
import { AlumniOverviewTab, AlumniRecordsTab, ExitClosuresTab } from './AlumniPeopleTabs';
import { AlumniAnnouncementsTab, AlumniEventsTab, AlumniJobsTab, AlumniReferralsTab, AlumniRequestsTab } from './AlumniProgramTabs';

const TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'records', label: 'Alumni' },
  { id: 'exits', label: 'Exit closures' },
  { id: 'requests', label: 'Document requests' },
  { id: 'posts', label: 'Announcements' },
  { id: 'events', label: 'Events' },
  { id: 'jobs', label: 'Jobs and rehire' },
  { id: 'referrals', label: 'Referrals' },
] as const;
type TabId = (typeof TABS)[number]['id'];

export function AdminAlumniPage() {
  const [params, setParams] = useSearchParams();
  const tab = (TABS.find((item) => item.id === params.get('tab'))?.id ?? 'overview') as TabId;

  return (
    <Page title="Alumni" subtitle="Former employees: records, portal access, requests, events and rehiring.">
      <Tabs tabs={TABS} value={tab} onChange={(id) => setParams({ tab: id }, { replace: true })} label="Alumni sections" />
      {tab === 'overview' ? <AlumniOverviewTab /> : null}
      {tab === 'records' ? <AlumniRecordsTab /> : null}
      {tab === 'exits' ? <ExitClosuresTab /> : null}
      {tab === 'requests' ? <AlumniRequestsTab /> : null}
      {tab === 'posts' ? <AlumniAnnouncementsTab /> : null}
      {tab === 'events' ? <AlumniEventsTab /> : null}
      {tab === 'jobs' ? <AlumniJobsTab /> : null}
      {tab === 'referrals' ? <AlumniReferralsTab /> : null}
    </Page>
  );
}
