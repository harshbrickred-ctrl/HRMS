import { Body, Controller, Get, Param, Post, Query, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser, type AuthUser } from '../auth/current-user.decorator';
import { Permissions } from '../rbac/permissions.decorator';
import { PermissionsGuard } from '../rbac/permissions.guard';
import { CancelLeaveDto, LeaveAdjustmentDto } from './dto/leave-admin.dto';
import { ApplyLeaveForEmployeeDto, LeaveDecisionDto } from './dto/leave.dto';
import { LeaveAdminService, type AdminRequestQuery } from './leave-admin.service';
import { LeaveConfigService } from './leave-config.service';
import { LeaveLedgerService } from './leave-ledger.service';
import { LeaveReportsService, reportToCsv, type ReportQuery } from './leave-reports.service';
import { LeaveService } from './leave.service';

/**
 * What HR does with leave day to day: run the request queue, look at balances and post
 * adjustments, and pull reports. Leave types, policies, settings, accrual, year end and the
 * holiday calendar are configuration and live in the admin portal (`leave/admin/*`) only.
 */
@Controller('leave/hr')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Permissions('leave.manage')
export class LeaveHrController {
  constructor(
    private readonly admin: LeaveAdminService,
    private readonly config: LeaveConfigService,
    private readonly leave: LeaveService,
    private readonly ledger: LeaveLedgerService,
    private readonly reports: LeaveReportsService,
  ) {}

  /** Read-only: HR needs the leave types to file a request for someone. */
  @Get('types')
  types(@CurrentUser() user: AuthUser) {
    return this.config.listTypes(user.tenantId);
  }

  @Get('requests')
  requests(@CurrentUser() user: AuthUser, @Query() query: AdminRequestQuery) {
    return this.admin.requests(user.tenantId, query);
  }

  @Post('requests')
  applyForEmployee(@CurrentUser() user: AuthUser, @Body() dto: ApplyLeaveForEmployeeDto) {
    return this.leave.applyForEmployee(user.userId, dto);
  }

  @Post('requests/:id/decision')
  decide(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: LeaveDecisionDto) {
    return this.leave.decide(user.userId, id, dto);
  }

  @Post('requests/:id/cancel')
  cancel(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: CancelLeaveDto) {
    return this.leave.cancel(user.userId, id, dto.reason);
  }

  @Get('balances')
  balances(@CurrentUser() user: AuthUser, @Query() query: { q?: string; departmentId?: string }) {
    return this.admin.balances(user.tenantId, query);
  }

  @Get('balances/:employeeId')
  employeeBalances(@CurrentUser() user: AuthUser, @Param('employeeId') employeeId: string) {
    return this.admin.employeeBalances(user.tenantId, employeeId);
  }

  @Post('balances/:employeeId/adjustments')
  adjust(
    @CurrentUser() user: AuthUser,
    @Param('employeeId') employeeId: string,
    @Body() dto: LeaveAdjustmentDto,
  ) {
    return this.ledger.adjust(user.tenantId, user.userId, employeeId, dto);
  }

  @Get('reports/:kind')
  async report(
    @CurrentUser() user: AuthUser,
    @Param('kind') kind: string,
    @Query() query: ReportQuery & { format?: string },
    @Res({ passthrough: true }) res: Response,
  ) {
    const report = await this.reports.build(user.tenantId, kind, query);
    if (query.format === 'csv') {
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${report.fileName}"`);
      return reportToCsv(report);
    }
    return report;
  }
}
