import { Module, forwardRef } from '@nestjs/common';
import { RbacModule } from '../rbac/rbac.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { AdminAttendanceController } from '../admin/attendance/admin-attendance.controller';
import { AttendanceAdminController } from './attendance-admin.controller';
import { AttendanceSelfController } from './attendance-self.controller';
import { AttendanceTeamController } from './attendance-team.controller';
import { AttendanceService } from './attendance.service';
import { IclockController } from './iclock.controller';

@Module({
  imports: [RbacModule, forwardRef(() => NotificationsModule)],
  controllers: [
    AttendanceSelfController,
    AttendanceTeamController,
    AttendanceAdminController,
    IclockController,
    AdminAttendanceController,
  ],
  providers: [AttendanceService],
  exports: [AttendanceService],
})
export class AttendanceModule {}
