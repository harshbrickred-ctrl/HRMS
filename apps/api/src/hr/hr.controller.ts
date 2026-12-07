import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Param,
  Patch,
  Post,
  Put,
  StreamableFile,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser, type AuthUser } from '../auth/current-user.decorator';
import { Permissions } from '../rbac/permissions.decorator';
import { PermissionsGuard } from '../rbac/permissions.guard';
import {
  BulkCreateEmployeesDto,
  CreateEmployeeDto,
  CreateTeamDto,
  NameDto,
  UpdateEmployeeDto,
  UpdateTeamDto,
} from './dto/hr.dto';
import { HrService } from './hr.service';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { memoryStorage } = require('multer') as { memoryStorage: () => unknown };

type UploadFile = {
  originalname: string;
  buffer: Buffer;
  size: number;
};

@Controller('hr')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Permissions('hr.manage')
export class HrController {
  constructor(private readonly hr: HrService) {}

  @Get('org')
  org(@CurrentUser() user: AuthUser) {
    return this.hr.org(user.tenantId);
  }

  @Get('roles')
  roles(@CurrentUser() user: AuthUser) {
    return this.hr.listRoles(user.tenantId);
  }

  @Post('departments')
  createDepartment(@CurrentUser() user: AuthUser, @Body() dto: NameDto) {
    return this.hr.createDepartment(user.tenantId, dto);
  }

  @Patch('departments/:id')
  renameDepartment(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: NameDto,
  ) {
    return this.hr.renameDepartment(user.tenantId, id, dto);
  }

  @Delete('departments/:id')
  deleteDepartment(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.hr.deleteDepartment(user.tenantId, id);
  }

  @Post('locations')
  createLocation(@CurrentUser() user: AuthUser, @Body() dto: NameDto) {
    return this.hr.createLocation(user.tenantId, dto);
  }

  @Patch('locations/:id')
  renameLocation(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: NameDto,
  ) {
    return this.hr.renameLocation(user.tenantId, id, dto);
  }

  @Delete('locations/:id')
  deleteLocation(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.hr.deleteLocation(user.tenantId, id);
  }

  @Post('grades')
  createGrade(@CurrentUser() user: AuthUser, @Body() dto: NameDto) {
    return this.hr.createJobMaster(user.tenantId, 'grade', dto.name);
  }

  @Patch('grades/:id')
  renameGrade(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: NameDto,
  ) {
    return this.hr.renameJobMaster(user.tenantId, 'grade', id, dto.name);
  }

  @Delete('grades/:id')
  deleteGrade(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.hr.deleteJobMaster(user.tenantId, 'grade', id);
  }

  @Post('levels')
  createLevel(@CurrentUser() user: AuthUser, @Body() dto: NameDto) {
    return this.hr.createJobMaster(user.tenantId, 'level', dto.name);
  }

  @Patch('levels/:id')
  renameLevel(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: NameDto,
  ) {
    return this.hr.renameJobMaster(user.tenantId, 'level', id, dto.name);
  }

  @Delete('levels/:id')
  deleteLevel(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.hr.deleteJobMaster(user.tenantId, 'level', id);
  }

  @Post('designations')
  createDesignation(@CurrentUser() user: AuthUser, @Body() dto: NameDto) {
    return this.hr.createJobMaster(user.tenantId, 'designation', dto.name);
  }

  @Patch('designations/:id')
  renameDesignation(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: NameDto,
  ) {
    return this.hr.renameJobMaster(user.tenantId, 'designation', id, dto.name);
  }

  @Delete('designations/:id')
  deleteDesignation(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.hr.deleteJobMaster(user.tenantId, 'designation', id);
  }

  @Post('employment-types')
  createEmploymentType(@CurrentUser() user: AuthUser, @Body() dto: NameDto) {
    return this.hr.createJobMaster(user.tenantId, 'employmentType', dto.name);
  }

  @Patch('employment-types/:id')
  renameEmploymentType(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: NameDto,
  ) {
    return this.hr.renameJobMaster(user.tenantId, 'employmentType', id, dto.name);
  }

  @Delete('employment-types/:id')
  deleteEmploymentType(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.hr.deleteJobMaster(user.tenantId, 'employmentType', id);
  }

  @Post('teams')
  createTeam(@CurrentUser() user: AuthUser, @Body() dto: CreateTeamDto) {
    return this.hr.createTeam(user.tenantId, dto);
  }

  @Patch('teams/:id')
  updateTeam(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: UpdateTeamDto,
  ) {
    return this.hr.updateTeam(user.tenantId, id, dto);
  }

  @Delete('teams/:id')
  deleteTeam(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.hr.deleteTeam(user.tenantId, id);
  }

  @Get('employees')
  employees(@CurrentUser() user: AuthUser) {
    return this.hr.listEmployees(user.tenantId);
  }

  @Get('employees/:id')
  employee(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.hr.getEmployee(user.tenantId, id);
  }

  @Post('employees')
  createEmployee(@CurrentUser() user: AuthUser, @Body() dto: CreateEmployeeDto) {
    return this.hr.createEmployee(user.tenantId, user.userId, dto);
  }

  @Post('employees/bulk')
  createEmployeesBulk(@CurrentUser() user: AuthUser, @Body() dto: BulkCreateEmployeesDto) {
    return this.hr.createEmployeesBulk(user.tenantId, user.userId, dto.employees);
  }

  @Patch('employees/:id')
  updateEmployee(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: UpdateEmployeeDto,
  ) {
    return this.hr.updateEmployee(user.tenantId, user.userId, id, dto);
  }

  @Post('employees/:id/photo')
  @UseInterceptors(
    FileInterceptor('file', { storage: memoryStorage(), limits: { fileSize: 2 * 1024 * 1024 } }),
  )
  uploadPhoto(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @UploadedFile() file: UploadFile,
  ) {
    return this.hr.setEmployeePhoto(user.tenantId, user.userId, id, file);
  }

  @Delete('employees/:id/photo')
  clearPhoto(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.hr.clearEmployeePhoto(user.tenantId, user.userId, id);
  }

  @Post('employees/:id/documents')
  @UseInterceptors(
    FileInterceptor('file', { storage: memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } }),
  )
  upload(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @UploadedFile() file: UploadFile,
    @Body('category') category: string,
  ) {
    return this.hr.addDocument(user.tenantId, id, file, category ?? '');
  }

  @Delete('employees/:id/documents/:documentId')
  removeDocument(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Param('documentId') documentId: string,
  ) {
    return this.hr.deleteDocument(user.tenantId, id, documentId);
  }

  @Get('employees/:id/documents/:documentId')
  @Header('Content-Type', 'application/octet-stream')
  async download(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Param('documentId') documentId: string,
  ) {
    const file = await this.hr.openDocument(user.tenantId, id, documentId);
    return new StreamableFile(file.stream, {
      disposition: `attachment; filename="${file.fileName.replace(/"/g, '')}"`,
    });
  }
}

@Controller('hr/me')
@UseGuards(JwtAuthGuard)
export class HrSelfController {
  constructor(private readonly hr: HrService) {}

  @Get()
  me(@CurrentUser() user: AuthUser) {
    return this.hr.me(user.userId);
  }

  @Get('directory')
  directory(@CurrentUser() user: AuthUser) {
    return this.hr.directory(user.tenantId);
  }

  @Get('documents/:documentId')
  @Header('Content-Type', 'application/octet-stream')
  async download(
    @CurrentUser() user: AuthUser,
    @Param('documentId') documentId: string,
  ) {
    const file = await this.hr.openMyDocument(user.userId, documentId);
    return new StreamableFile(file.stream, {
      disposition: `attachment; filename="${file.fileName.replace(/"/g, '')}"`,
    });
  }
}
