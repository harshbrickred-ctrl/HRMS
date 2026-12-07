import { Module } from '@nestjs/common';
import { RbacModule } from '../rbac/rbac.module';
import { AdminReportsController } from '../admin/reports/admin-reports.controller';
import { ReportsController } from './reports.controller';
import { ReportsService } from './reports.service';

@Module({
  imports: [RbacModule],
  controllers: [ReportsController, AdminReportsController],
  providers: [ReportsService],
})
export class ReportsModule {}
