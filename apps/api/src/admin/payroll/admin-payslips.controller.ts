// Admin-only copy of payslips/payslips.controller.ts. Same behaviour; admin route prefix and admin.* permission.
import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  Post,
  StreamableFile,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { CurrentUser, type AuthUser } from '../../auth/current-user.decorator';
import { Permissions } from '../../rbac/permissions.decorator';
import { PermissionsGuard } from '../../rbac/permissions.guard';
import { PayslipsService } from '../../payslips/payslips.service';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { memoryStorage } = require('multer') as {
  memoryStorage: () => unknown;
};

type UploadFile = { originalname: string; buffer: Buffer; size: number };

@Controller('admin/payslips')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class AdminPayslipsController {
  constructor(private readonly payslips: PayslipsService) {}

  @Get('employees/:employeeId')
  @Permissions('admin.payroll.manage')
  listEmployee(@CurrentUser() user: AuthUser, @Param('employeeId') employeeId: string) {
    return this.payslips.listForEmployee(user.tenantId, employeeId);
  }

  @Post('employees/:employeeId')
  @Permissions('admin.payroll.manage')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: 10 * 1024 * 1024 },
    }),
  )
  upload(
    @CurrentUser() user: AuthUser,
    @Param('employeeId') employeeId: string,
    @UploadedFile() file: UploadFile,
    @Body('month') month: string,
    @Body('label') label: string,
  ) {
    return this.payslips.upload(user.tenantId, user.userId, employeeId, month, label ?? '', file);
  }

  @Get('employees/:employeeId/:id')
  @Permissions('admin.payroll.manage')
  @Header('Content-Type', 'application/pdf')
  async downloadHr(
    @CurrentUser() user: AuthUser,
    @Param('employeeId') employeeId: string,
    @Param('id') id: string,
  ) {
    const file = await this.payslips.openForHr(user.tenantId, employeeId, id);
    return new StreamableFile(file.stream, {
      disposition: `attachment; filename="${file.fileName.replace(/"/g, '')}"`,
    });
  }
}
