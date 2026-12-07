import { Module } from '@nestjs/common';
import { RbacModule } from '../rbac/rbac.module';
import { AdminAuditController } from './audit/admin-audit.controller';
import { AdminAuditService } from './audit/admin-audit.service';

/**
 * Admin portal API. Most admin controllers (admin/hr, admin/payroll, admin/assets, ...)
 * are declared by the module that owns their services, because Nest resolves a
 * controller's dependencies inside its own module. This module holds the ones with no
 * other home, such as the audit log.
 */
@Module({
  imports: [RbacModule],
  controllers: [AdminAuditController],
  providers: [AdminAuditService],
})
export class AdminModule {}
