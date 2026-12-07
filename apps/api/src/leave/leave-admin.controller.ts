import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Headers,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser, type AuthUser } from '../auth/current-user.decorator';
import { PrismaService } from '../prisma/prisma.service';
import { Permissions } from '../rbac/permissions.decorator';
import { PermissionsGuard } from '../rbac/permissions.guard';
import { HolidayDto } from '../attendance/dto/attendance.dto';
import {
  CancelLeaveDto,
  LeaveAdjustmentDto,
  LeaveSettingsDto,
  SaveLeaveTypeDto,
  SavePolicyDto,
  SavePolicyRulesDto,
  YearEndDto,
} from './dto/leave-admin.dto';
import { ApplyLeaveForEmployeeDto, LeaveDecisionDto } from './dto/leave.dto';
import { LeaveAdminService, type AdminRequestQuery } from './leave-admin.service';
import { LeaveConfigService } from './leave-config.service';
import { LeaveEntitlementService } from './leave-entitlement.service';
import { LeaveLedgerService } from './leave-ledger.service';
import { LeaveReportsService, reportToCsv, type ReportQuery } from './leave-reports.service';
import { LeaveService } from './leave.service';

/**
 * Everything the Leave Admin screen needs. This is the only place leave configuration,
 * balances, holidays and reports are managed, and every route needs `admin.leave.manage` (held only by SYS).
 */
@Controller('leave/admin')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Permissions('admin.leave.manage')
export class LeaveAdminController {
  constructor(
    private readonly admin: LeaveAdminService,
    private readonly config: LeaveConfigService,
    private readonly leave: LeaveService,
    private readonly ledger: LeaveLedgerService,
    private readonly entitlement: LeaveEntitlementService,
    private readonly reports: LeaveReportsService,
  ) {}

  @Get('overview')
  overview(@CurrentUser() user: AuthUser) {
    return this.admin.overview(user.tenantId);
  }

  // ---- Leave types -----------------------------------------------------------

  @Get('types')
  types(@CurrentUser() user: AuthUser) {
    return this.config.listTypes(user.tenantId);
  }

  @Post('types')
  createType(@CurrentUser() user: AuthUser, @Body() dto: SaveLeaveTypeDto) {
    return this.config.createType(user.tenantId, user.userId, dto);
  }

  @Patch('types/:id')
  updateType(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: SaveLeaveTypeDto) {
    return this.config.updateType(user.tenantId, user.userId, id, dto);
  }

  @Delete('types/:id')
  deleteType(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.config.deleteType(user.tenantId, user.userId, id);
  }

  // ---- Policies --------------------------------------------------------------

  @Get('policies')
  policies(@CurrentUser() user: AuthUser) {
    return this.config.listPolicies(user.tenantId);
  }

  @Post('policies')
  createPolicy(@CurrentUser() user: AuthUser, @Body() dto: SavePolicyDto) {
    return this.config.createPolicy(user.tenantId, user.userId, dto);
  }

  @Patch('policies/:id')
  updatePolicy(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: SavePolicyDto) {
    return this.config.updatePolicy(user.tenantId, user.userId, id, dto);
  }

  @Delete('policies/:id')
  deletePolicy(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.config.deletePolicy(user.tenantId, user.userId, id);
  }

  @Put('policies/:id/rules')
  saveRules(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: SavePolicyRulesDto) {
    return this.config.saveRules(user.tenantId, user.userId, id, dto);
  }

  // ---- Settings --------------------------------------------------------------

  @Get('settings')
  settings(@CurrentUser() user: AuthUser) {
    return this.config.settings(user.tenantId);
  }

  @Put('settings')
  updateSettings(@CurrentUser() user: AuthUser, @Body() dto: LeaveSettingsDto) {
    return this.config.updateSettings(user.tenantId, user.userId, dto);
  }

  // ---- Requests --------------------------------------------------------------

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

  // ---- Balances and ledger ---------------------------------------------------

  @Get('balances')
  balances(@CurrentUser() user: AuthUser, @Query() query: { q?: string; departmentId?: string }) {
    return this.admin.balances(user.tenantId, query);
  }

  @Get('balances/:employeeId')
  employeeBalances(@CurrentUser() user: AuthUser, @Param('employeeId') employeeId: string) {
    return this.admin.employeeBalances(user.tenantId, employeeId);
  }

  @Post('balances/:employeeId/provision')
  reprovision(@CurrentUser() user: AuthUser, @Param('employeeId') employeeId: string) {
    return this.admin.reprovision(user.tenantId, employeeId);
  }

  @Post('balances/:employeeId/adjustments')
  adjust(
    @CurrentUser() user: AuthUser,
    @Param('employeeId') employeeId: string,
    @Body() dto: LeaveAdjustmentDto,
  ) {
    return this.ledger.adjust(user.tenantId, user.userId, employeeId, dto);
  }

  // ---- Holidays --------------------------------------------------------------

  @Get('holidays')
  holidays(@CurrentUser() user: AuthUser, @Query('year') year?: string) {
    return this.admin.holidays(user.tenantId, year);
  }

  @Post('holidays')
  createHoliday(@CurrentUser() user: AuthUser, @Body() dto: HolidayDto) {
    return this.admin.createHoliday(user.tenantId, user.userId, dto);
  }

  @Post('holidays/import')
  importHolidays(
    @CurrentUser() user: AuthUser,
    @Body() body: { items?: Array<{ date: string; name: string; locationId?: string }> },
  ) {
    return this.admin.importHolidays(user.tenantId, user.userId, body.items ?? []);
  }

  @Patch('holidays/:id')
  updateHoliday(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: HolidayDto) {
    return this.admin.updateHoliday(user.tenantId, user.userId, id, dto);
  }

  @Delete('holidays/:id')
  deleteHoliday(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.admin.deleteHoliday(user.tenantId, user.userId, id);
  }

  // ---- Accrual and year end --------------------------------------------------

  @Post('accrual/run')
  runAccrual(@CurrentUser() user: AuthUser) {
    return this.entitlement.runAccrual(user.tenantId);
  }

  @Get('year-end/preview')
  yearEndPreview(@CurrentUser() user: AuthUser, @Query('cycleStart') cycleStart?: string) {
    return this.entitlement.yearEndPreview(user.tenantId, cycleStart);
  }

  @Post('year-end/close')
  yearEndClose(@CurrentUser() user: AuthUser, @Body() dto: YearEndDto) {
    return this.entitlement.yearEndClose(user.tenantId, user.userId, dto.cycleStart);
  }

  // ---- Reports ---------------------------------------------------------------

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

/**
 * Scheduled accrual. Not behind a login because the platform scheduler cannot sign in, so it
 * is protected by a shared secret instead. With no secret configured it refuses every call.
 */
@Controller('leave/admin/accrual')
export class LeaveCronController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly entitlement: LeaveEntitlementService,
  ) {}

  @Get('cron')
  async cron(@Headers('authorization') authorization?: string) {
    // Shared vercel.json schedules this on every API project; only production sets ALLOW_CRON.
    if (process.env.ALLOW_CRON !== 'true') {
      return { skipped: true, reason: 'ALLOW_CRON is not enabled on this deployment.' };
    }
    const secret = process.env.CRON_SECRET;
    if (!secret || authorization !== `Bearer ${secret}`) {
      throw new ForbiddenException('Not allowed.');
    }
    const tenants = await this.prisma.tenant.findMany({ select: { id: true } });
    let entries = 0;
    for (const tenant of tenants) {
      const result = await this.entitlement.runAccrual(tenant.id);
      entries += result.entries;
    }
    return { tenants: tenants.length, entries };
  }
}
