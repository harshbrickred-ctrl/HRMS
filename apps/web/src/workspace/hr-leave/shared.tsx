import type { HrOrg } from '../hrApi';
import type { LeaveTypeRow } from './hrLeaveApi';

// Small UI primitives only; everything else on this page is HR's own.
export * from '../../admin/kit';

export type HrLeaveContext = {
  org: HrOrg;
  types: LeaveTypeRow[];
  /** Called after anything that changes the counts shown in the header. */
  refreshOverview: () => void;
};
