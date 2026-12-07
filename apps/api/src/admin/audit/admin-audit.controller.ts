import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { CurrentUser, type AuthUser } from '../../auth/current-user.decorator';
import { Permissions } from '../../rbac/permissions.decorator';
import { PermissionsGuard } from '../../rbac/permissions.guard';
import { AdminAuditService, type AuditQuery } from './admin-audit.service';

@Controller('admin/audit')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Permissions('audit.read')
export class AdminAuditController {
  constructor(private readonly audit: AdminAuditService) {}

  @Get()
  list(@CurrentUser() user: AuthUser, @Query() query: AuditQuery) {
    return this.audit.list(user.tenantId, query);
  }

  @Get('facets')
  facets(@CurrentUser() user: AuthUser) {
    return this.audit.facets(user.tenantId);
  }
}
