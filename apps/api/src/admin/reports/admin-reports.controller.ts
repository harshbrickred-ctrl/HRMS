// Admin-only copy of reports/reports.controller.ts. Same behaviour; admin route prefix and admin.* permission.
import { Controller, Get, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { CurrentUser, type AuthUser } from '../../auth/current-user.decorator';
import { Permissions } from '../../rbac/permissions.decorator';
import { PermissionsGuard } from '../../rbac/permissions.guard';
import { ReportsService } from '../../reports/reports.service';

@Controller('admin/reports')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class AdminReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get('summary')
  @Permissions('admin.reports.read')
  summary(@CurrentUser() user: AuthUser) {
    return this.reports.summary(user.tenantId);
  }

  @Get('workflows')
  @Permissions('admin.reports.read')
  workflows(@CurrentUser() user: AuthUser) {
    return this.reports.workflows(user.tenantId);
  }
}
