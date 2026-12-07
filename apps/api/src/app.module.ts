import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { APP_GUARD } from '@nestjs/core';
import { PrismaModule } from './prisma/prisma.module';
import { AuthModule } from './auth/auth.module';
import { RbacModule } from './rbac/rbac.module';
import { HrModule } from './hr/hr.module';
import { AttendanceModule } from './attendance/attendance.module';
import { LeaveModule } from './leave/leave.module';
import { NotificationsModule } from './notifications/notifications.module';
import { HelpdeskModule } from './helpdesk/helpdesk.module';
import { ReportsModule } from './reports/reports.module';
import { PayslipsModule } from './payslips/payslips.module';
import { SalaryModule } from './salary/salary.module';
import { ReimbursementModule } from './reimbursement/reimbursement.module';
import { TaxModule } from './tax/tax.module';
import { AssetsModule } from './assets/assets.module';
import { AlumniModule } from './alumni/alumni.module';
import { AppraisalsModule } from './appraisals/appraisals.module';
import { AdminModule } from './admin/admin.module';
import { HealthController } from './health.controller';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 120 }]),
    PrismaModule,
    AuthModule,
    RbacModule,
    HrModule,
    AttendanceModule,
    NotificationsModule,
    LeaveModule,
    HelpdeskModule,
    ReportsModule,
    PayslipsModule,
    SalaryModule,
    ReimbursementModule,
    TaxModule,
    AssetsModule,
    AlumniModule,
    AppraisalsModule,
    AdminModule,
  ],
  controllers: [HealthController],
  providers: [
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
  ],
})
export class AppModule {}
