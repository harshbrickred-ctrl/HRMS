// Admin-only copy of attendance/attendance-admin.controller.ts. Same behaviour; admin route prefix and admin.* permission.
import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Param,
  Patch,
  Post,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { CurrentUser, type AuthUser } from '../../auth/current-user.decorator';
import { Permissions } from '../../rbac/permissions.decorator';
import { PermissionsGuard } from '../../rbac/permissions.guard';
import { AttendanceService } from '../../attendance/attendance.service';
import {
  AssignmentDto,
  CommKeyDto,
  DeviceDto,
  EnrollmentDto,
  HolidayDto,
  MapPunchDto,
  OverrideDto,
  PolicyDto,
  ShiftDto,
} from '../../attendance/dto/attendance.dto';

function monthQuery(year?: string, month?: string) {
  const now = new Date();
  return {
    year: Number(year) || now.getFullYear(),
    month: Number(month) || now.getMonth() + 1,
  };
}

@Controller('admin/attendance')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class AdminAttendanceController {
  constructor(private readonly attendance: AttendanceService) {}

  @Get('shifts')
  @Permissions('admin.attendance.manage')
  shifts(@CurrentUser() user: AuthUser) {
    return this.attendance.listShifts(user.tenantId);
  }

  @Post('shifts')
  @Permissions('admin.attendance.manage')
  createShift(@CurrentUser() user: AuthUser, @Body() dto: ShiftDto) {
    return this.attendance.createShift(user.tenantId, user.userId, dto);
  }

  @Post('assignments')
  @Permissions('admin.attendance.manage')
  assign(@CurrentUser() user: AuthUser, @Body() dto: AssignmentDto) {
    return this.attendance.assignShift(user.tenantId, user.userId, dto);
  }

  @Get('holidays')
  @Permissions('admin.attendance.manage')
  holidays(@CurrentUser() user: AuthUser) {
    return this.attendance.listHolidays(user.tenantId);
  }

  @Post('holidays')
  @Permissions('admin.attendance.manage')
  createHoliday(@CurrentUser() user: AuthUser, @Body() dto: HolidayDto) {
    return this.attendance.createHoliday(user.tenantId, user.userId, dto);
  }

  @Delete('holidays/:id')
  @Permissions('admin.attendance.manage')
  deleteHoliday(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.attendance.deleteHoliday(user.tenantId, user.userId, id);
  }

  @Get('policy')
  @Permissions('admin.attendance.manage')
  policy(@CurrentUser() user: AuthUser) {
    return this.attendance.getPolicy(user.tenantId);
  }

  @Patch('policy')
  @Permissions('admin.attendance.manage')
  updatePolicy(@CurrentUser() user: AuthUser, @Body() dto: PolicyDto) {
    return this.attendance.updatePolicy(user.tenantId, user.userId, dto);
  }

  @Get('pay')
  @Permissions('admin.attendance.manage')
  pay(
    @CurrentUser() user: AuthUser,
    @Query('year') year?: string,
    @Query('month') month?: string,
  ) {
    const query = monthQuery(year, month);
    return this.attendance.paySummary(user.tenantId, query.year, query.month);
  }

  @Get('exceptions')
  @Permissions('admin.attendance.manage')
  exceptions(
    @CurrentUser() user: AuthUser,
    @Query('year') year?: string,
    @Query('month') month?: string,
  ) {
    const query = monthQuery(year, month);
    return this.attendance.companyExceptions(user.tenantId, query.year, query.month);
  }

  @Get('unmatched')
  @Permissions('admin.attendance.manage')
  unmatched(@CurrentUser() user: AuthUser) {
    return this.attendance.unmatched(user.tenantId);
  }

  @Post('unmatched/:id/map')
  @Permissions('admin.attendance.manage')
  map(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: MapPunchDto,
  ) {
    return this.attendance.mapUnmatched(user.tenantId, user.userId, id, dto.employeeId);
  }

  @Post('days/:employeeId/:date/override')
  @Permissions('admin.attendance.manage')
  override(
    @CurrentUser() user: AuthUser,
    @Param('employeeId') employeeId: string,
    @Param('date') date: string,
    @Body() dto: OverrideDto,
  ) {
    return this.attendance.override(user.tenantId, user.userId, employeeId, date, dto);
  }

  @Get('periods/:year/:month')
  @Permissions('admin.attendance.manage')
  period(
    @CurrentUser() user: AuthUser,
    @Param('year') year: string,
    @Param('month') month: string,
  ) {
    return this.attendance.period(user.tenantId, Number(year), Number(month));
  }

  @Post('periods/:year/:month/lock')
  @Permissions('admin.attendance.manage')
  lock(
    @CurrentUser() user: AuthUser,
    @Param('year') year: string,
    @Param('month') month: string,
  ) {
    return this.attendance.lockPeriod(user.tenantId, user.userId, Number(year), Number(month));
  }

  @Get('register/:year/:month')
  @Permissions('admin.attendance.manage')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  async register(
    @CurrentUser() user: AuthUser,
    @Param('year') year: string,
    @Param('month') month: string,
    @Res() res: Response,
  ) {
    const y = Number(year);
    const m = Number(month);
    const csv = await this.attendance.registerCsv(user.tenantId, y, m);
    const file = `attendance-${y}-${String(m).padStart(2, '0')}.csv`;
    res.setHeader('Content-Disposition', `attachment; filename="${file}"`);
    res.send(csv);
  }

  @Get('devices')
  @Permissions('admin.attendance.manage')
  devices(@CurrentUser() user: AuthUser) {
    return this.attendance.listDevices(user.tenantId);
  }

  @Post('devices')
  @Permissions('admin.attendance.manage')
  createDevice(@CurrentUser() user: AuthUser, @Body() dto: DeviceDto) {
    return this.attendance.createDevice(user.tenantId, user.userId, dto);
  }

  @Post('devices/:id/comm-key')
  @Permissions('admin.attendance.manage')
  commKey(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: CommKeyDto,
  ) {
    return this.attendance.rotateCommKey(user.tenantId, user.userId, id, dto);
  }

  @Post('devices/:id/enrollments')
  @Permissions('admin.attendance.manage')
  enroll(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: EnrollmentDto,
  ) {
    return this.attendance.enroll(user.tenantId, user.userId, id, dto);
  }

  @Delete('devices/:id/enrollments/:enrollmentId')
  @Permissions('admin.attendance.manage')
  revoke(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Param('enrollmentId') enrollmentId: string,
  ) {
    return this.attendance.revokeEnrollment(user.tenantId, user.userId, id, enrollmentId);
  }
}
