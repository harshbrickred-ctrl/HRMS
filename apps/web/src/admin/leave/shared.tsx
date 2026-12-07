import type { HrOrg } from '../api/workforceApi';
import type { LeaveTypeRow } from './leaveAdminApi';

export * from '../kit';

export type AdminContext = {
  org: HrOrg;
  types: LeaveTypeRow[];
  reloadTypes: () => Promise<void>;
  /** Called after anything that changes the counts shown in the header. */
  refreshOverview: () => void;
};
