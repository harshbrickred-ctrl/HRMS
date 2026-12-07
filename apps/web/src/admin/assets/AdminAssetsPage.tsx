import { useSearchParams } from 'react-router-dom';
import { Page, Tabs } from '../kit';
import { AssetRegisterTab } from './AssetRegisterTab';
import { IssueReturnTab, MaintenanceTab, RequestsTab, TicketsTab } from './AssetOperationsTabs';
import { AssetApproversTab, AssetCategoriesTab, AssetOverviewTab, AssetReportsTab } from './AssetSetupTabs';

const TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'register', label: 'Register' },
  { id: 'issue', label: 'Issue and return' },
  { id: 'requests', label: 'Requests' },
  { id: 'maintenance', label: 'Maintenance' },
  { id: 'tickets', label: 'Tickets' },
  { id: 'categories', label: 'Categories' },
  { id: 'reports', label: 'Reports' },
  { id: 'approvers', label: 'Approvers' },
] as const;
type TabId = (typeof TABS)[number]['id'];

export function AdminAssetsPage() {
  const [params, setParams] = useSearchParams();
  const tab = (TABS.find((item) => item.id === params.get('tab'))?.id ?? 'overview') as TabId;

  return (
    <Page title="Assets" subtitle="The asset register, who holds what, requests, repairs and reports.">
      <Tabs tabs={TABS} value={tab} onChange={(id) => setParams({ tab: id }, { replace: true })} label="Asset sections" />
      {tab === 'overview' ? <AssetOverviewTab /> : null}
      {tab === 'register' ? <AssetRegisterTab /> : null}
      {tab === 'issue' ? <IssueReturnTab /> : null}
      {tab === 'requests' ? <RequestsTab /> : null}
      {tab === 'maintenance' ? <MaintenanceTab /> : null}
      {tab === 'tickets' ? <TicketsTab /> : null}
      {tab === 'categories' ? <AssetCategoriesTab /> : null}
      {tab === 'reports' ? <AssetReportsTab /> : null}
      {tab === 'approvers' ? <AssetApproversTab /> : null}
    </Page>
  );
}
