import { Module } from '@nestjs/common';
import { AttendanceModule } from '../attendance/attendance.module';
import { LeaveModule } from '../leave/leave.module';
import { RbacModule } from '../rbac/rbac.module';
import { AdminHrController } from '../admin/hr/admin-hr.controller';
import { HrController, HrSelfController } from './hr.controller';
import { HrService } from './hr.service';

@Module({
  imports: [RbacModule, AttendanceModule, LeaveModule],
  controllers: [HrController, HrSelfController, AdminHrController],
  providers: [HrService],
  exports: [HrService],
})
export class HrModule {}
