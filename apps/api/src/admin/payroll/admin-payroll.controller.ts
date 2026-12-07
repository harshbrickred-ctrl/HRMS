// Admin-only copy of salary/salary.controller.ts. Same behaviour; admin route prefix and admin.* permission.
import { Body, Controller, Get, Param, Post, Put, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { CurrentUser, type AuthUser } from '../../auth/current-user.decorator';
import { Permissions } from '../../rbac/permissions.decorator';
import { PermissionsGuard } from '../../rbac/permissions.guard';
import { BankTransferService } from '../../salary/bank-transfer.service';
import { AuthoriseTransferDto, BankFileDto, CreateTransferBatchDto, LockMonthDto, MonthDto, ReconcilePayoutDto, RetryPayoutDto, SaveMonthDto, SaveStructureDto, TransferOtpDto, UploadSalaryDto } from '../../salary/dto/salary.dto';
import { SalaryService } from '../../salary/salary.service';

@Controller('admin/payroll')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class AdminPayrollController {
  constructor(
    private readonly salary: SalaryService,
    private readonly transfers: BankTransferService,
  ) {}

  @Get('month')
  @Permissions('admin.payroll.manage')
  list(@CurrentUser() user: AuthUser, @Query('month') month: string) {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month ?? '')) {
      month = currentMonth();
    }
    return this.salary.list(user.tenantId, month);
  }

  @Put('structures/:employeeId')
  @Permissions('admin.payroll.manage')
  saveStructure(
    @CurrentUser() user: AuthUser,
    @Param('employeeId') employeeId: string,
    @Body() dto: SaveStructureDto,
  ) {
    return this.salary.saveStructure(user.tenantId, employeeId, dto);
  }

  @Put('employees/:employeeId/month')
  @Permissions('admin.payroll.manage')
  saveMonth(
    @CurrentUser() user: AuthUser,
    @Param('employeeId') employeeId: string,
    @Body() dto: SaveMonthDto,
  ) {
    return this.salary.saveMonth(user.tenantId, employeeId, dto);
  }

  @Post('generate')
  @Permissions('admin.payroll.manage')
  generate(@CurrentUser() user: AuthUser, @Body() dto: MonthDto) {
    return this.salary.generate(user.tenantId, dto.month);
  }

  @Post('approve')
  @Permissions('admin.payroll.manage')
  approve(@CurrentUser() user: AuthUser, @Body() dto: MonthDto) {
    return this.salary.approvePayroll(user.tenantId, user, dto.month);
  }

  @Get('payout')
  @Permissions('admin.payroll.manage')
  payout(@CurrentUser() user: AuthUser, @Query('month') month: string) {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month ?? '')) {
      month = currentMonth();
    }
    return this.salary.payout(user.tenantId, month);
  }

  @Post('payout/file')
  @Permissions('admin.payroll.manage')
  bankFile(@CurrentUser() user: AuthUser, @Body() dto: BankFileDto) {
    return this.salary.bankFile(user.tenantId, dto);
  }

  @Post('payout/reconcile')
  @Permissions('admin.payroll.manage')
  reconcile(@CurrentUser() user: AuthUser, @Body() dto: ReconcilePayoutDto) {
    return this.salary.reconcile(user.tenantId, dto);
  }

  @Post('payout/retry')
  @Permissions('admin.payroll.manage')
  retry(@CurrentUser() user: AuthUser, @Body() dto: RetryPayoutDto) {
    return this.salary.retryPayout(user.tenantId, dto);
  }

  @Get('payout/direct')
  @Permissions('admin.payroll.manage')
  direct(@CurrentUser() user: AuthUser, @Query('month') month: string) {
    return this.transfers.overview(user, payrollMonth(month));
  }

  @Post('payout/direct/register')
  @Permissions('admin.payroll.manage')
  registerBank(@CurrentUser() user: AuthUser) {
    return this.transfers.register(user);
  }

  @Post('payout/direct/batches')
  @Permissions('admin.payroll.manage')
  createTransfer(@CurrentUser() user: AuthUser, @Body() dto: CreateTransferBatchDto) {
    return this.transfers.createBatch(user, dto.month, dto.employeeIds);
  }

  @Post('payout/direct/batches/:id/cancel')
  @Permissions('admin.payroll.manage')
  cancelTransfer(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.transfers.cancel(user, id);
  }

  @Post('payout/direct/batches/:id/otp')
  @Permissions('admin.payroll.manage')
  transferOtp(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.transfers.issueOtp(user, id);
  }

  @Post('payout/direct/batches/:id/verify')
  @Permissions('admin.payroll.manage')
  verifyTransfer(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: TransferOtpDto) {
    return this.transfers.verifyOtp(user, id, dto.otp);
  }

  @Post('payout/direct/batches/:id/authorise')
  @Permissions('admin.payroll.manage')
  authoriseTransfer(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: AuthoriseTransferDto) {
    return this.transfers.authorise(user, id, dto);
  }

  @Post('payout/direct/batches/:id/sync')
  @Permissions('admin.payroll.manage')
  syncTransfer(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.transfers.sync(user, id);
  }

  @Post('lock')
  @Permissions('admin.payroll.manage')
  lock(@CurrentUser() user: AuthUser, @Body() dto: LockMonthDto) {
    return this.salary.setLocked(user.tenantId, user, dto.month, dto.locked);
  }

  @Post('upload')
  @Permissions('admin.payroll.manage')
  upload(@CurrentUser() user: AuthUser, @Body() dto: UploadSalaryDto) {
    return this.salary.upload(user.tenantId, dto.kind, dto.csv, dto.month);
  }
}

function currentMonth() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

function payrollMonth(month: string) {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(month ?? '') ? month : currentMonth();
}
