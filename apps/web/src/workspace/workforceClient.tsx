import { createContext, useContext, type ReactNode } from 'react';
import * as hrApi from './hrApi';
import * as adminWorkforceApi from '../admin/api/workforceApi';

/** Shared manage-API surface used by Employees / Organization / Team Directory pages. */
export type WorkforceApi = {
  fetchHrOrg: typeof hrApi.fetchHrOrg;
  fetchHrEmployees: typeof hrApi.fetchHrEmployees;
  fetchHrRoles: typeof hrApi.fetchHrRoles;
  createHrEmployee: typeof hrApi.createHrEmployee;
  createHrEmployeesBulk: typeof hrApi.createHrEmployeesBulk;
  updateHrEmployee: typeof hrApi.updateHrEmployee;
  uploadHrPhoto: typeof hrApi.uploadHrPhoto;
  clearHrPhoto: typeof hrApi.clearHrPhoto;
  createDepartment: typeof hrApi.createDepartment;
  renameDepartment: typeof hrApi.renameDepartment;
  deleteDepartment: typeof hrApi.deleteDepartment;
  createLocation: typeof hrApi.createLocation;
  renameLocation: typeof hrApi.renameLocation;
  deleteLocation: typeof hrApi.deleteLocation;
  createJobMaster: typeof hrApi.createJobMaster;
  renameJobMaster: typeof hrApi.renameJobMaster;
  deleteJobMaster: typeof hrApi.deleteJobMaster;
  createTeam: typeof hrApi.createTeam;
  updateTeam: typeof hrApi.updateTeam;
  deleteTeam: typeof hrApi.deleteTeam;
};

export type WorkforcePaths = {
  organization: string;
  directory: string;
};

const defaultApi: WorkforceApi = {
  fetchHrOrg: hrApi.fetchHrOrg,
  fetchHrEmployees: hrApi.fetchHrEmployees,
  fetchHrRoles: hrApi.fetchHrRoles,
  createHrEmployee: hrApi.createHrEmployee,
  createHrEmployeesBulk: hrApi.createHrEmployeesBulk,
  updateHrEmployee: hrApi.updateHrEmployee,
  uploadHrPhoto: hrApi.uploadHrPhoto,
  clearHrPhoto: hrApi.clearHrPhoto,
  createDepartment: hrApi.createDepartment,
  renameDepartment: hrApi.renameDepartment,
  deleteDepartment: hrApi.deleteDepartment,
  createLocation: hrApi.createLocation,
  renameLocation: hrApi.renameLocation,
  deleteLocation: hrApi.deleteLocation,
  createJobMaster: hrApi.createJobMaster,
  renameJobMaster: hrApi.renameJobMaster,
  deleteJobMaster: hrApi.deleteJobMaster,
  createTeam: hrApi.createTeam,
  updateTeam: hrApi.updateTeam,
  deleteTeam: hrApi.deleteTeam,
};

const adminApi: WorkforceApi = {
  fetchHrOrg: adminWorkforceApi.fetchHrOrg,
  fetchHrEmployees: adminWorkforceApi.fetchHrEmployees,
  fetchHrRoles: adminWorkforceApi.fetchHrRoles,
  createHrEmployee: adminWorkforceApi.createHrEmployee,
  createHrEmployeesBulk: adminWorkforceApi.createHrEmployeesBulk,
  updateHrEmployee: adminWorkforceApi.updateHrEmployee,
  uploadHrPhoto: adminWorkforceApi.uploadHrPhoto,
  clearHrPhoto: adminWorkforceApi.clearHrPhoto,
  createDepartment: adminWorkforceApi.createDepartment,
  renameDepartment: adminWorkforceApi.renameDepartment,
  deleteDepartment: adminWorkforceApi.deleteDepartment,
  createLocation: adminWorkforceApi.createLocation,
  renameLocation: adminWorkforceApi.renameLocation,
  deleteLocation: adminWorkforceApi.deleteLocation,
  createJobMaster: adminWorkforceApi.createJobMaster,
  renameJobMaster: adminWorkforceApi.renameJobMaster,
  deleteJobMaster: adminWorkforceApi.deleteJobMaster,
  createTeam: adminWorkforceApi.createTeam,
  updateTeam: adminWorkforceApi.updateTeam,
  deleteTeam: adminWorkforceApi.deleteTeam,
};

const defaultPaths: WorkforcePaths = {
  organization: '/hr/organization',
  directory: '/hr/directory',
};

const adminPaths: WorkforcePaths = {
  organization: '/admin/organization',
  directory: '/admin/directory',
};

const WorkforceApiContext = createContext<WorkforceApi>(defaultApi);
const WorkforcePathsContext = createContext<WorkforcePaths>(defaultPaths);

export function useWorkforceApi() {
  return useContext(WorkforceApiContext);
}

export function useWorkforcePaths() {
  return useContext(WorkforcePathsContext);
}

/** Admin portal: same UX pages, `/api/v1/admin/hr/*` + `/admin/*` cross-links. */
export function AdminWorkforceProvider({ children }: { children: ReactNode }) {
  return (
    <WorkforceApiContext.Provider value={adminApi}>
      <WorkforcePathsContext.Provider value={adminPaths}>{children}</WorkforcePathsContext.Provider>
    </WorkforceApiContext.Provider>
  );
}
