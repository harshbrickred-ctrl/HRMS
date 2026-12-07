import { Module } from '@nestjs/common';
import { AttendanceModule } from '../attendance/attendance.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { RbacModule } from '../rbac/rbac.module';
import { LeaveAdminController, LeaveCronController } from './leave-admin.controller';
import { LeaveAdminService } from './leave-admin.service';
import { LeaveCompanyController } from './leave-company.controller';
import { LeaveConfigService } from './leave-config.service';
import { LeaveEntitlementService } from './leave-entitlement.service';
import { LeaveHrController } from './leave-hr.controller';
import { LeaveLedgerService } from './leave-ledger.service';
import { LeaveReportsService } from './leave-reports.service';
import { LeaveSelfController } from './leave-self.controller';
import { LeaveTeamController } from './leave-team.controller';
import { LeaveService } from './leave.service';

@Module({
  imports: [RbacModule, AttendanceModule, NotificationsModule],
  controllers: [
    LeaveSelfController,
    LeaveTeamController,
    LeaveCompanyController,
    LeaveAdminController,
    LeaveHrController,
    LeaveCronController,
  ],
  providers: [
    LeaveService,
    LeaveLedgerService,
    LeaveEntitlementService,
    LeaveConfigService,
    LeaveAdminService,
    LeaveReportsService,
  ],
  exports: [LeaveService, LeaveLedgerService, LeaveEntitlementService],
})
export class LeaveModule {}
