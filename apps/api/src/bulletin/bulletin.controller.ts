import { Body, Controller, Delete, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser, type AuthUser } from '../auth/current-user.decorator';
import { Permissions } from '../rbac/permissions.decorator';
import { PermissionsGuard } from '../rbac/permissions.guard';
import { BulletinService } from './bulletin.service';
import { CreateBulletinDto, UpdateBulletinDto } from './dto/bulletin.dto';

@Controller('bulletins')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class BulletinController {
  constructor(private readonly bulletins: BulletinService) {}

  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.bulletins.list(user.tenantId);
  }

  @Post()
  @Permissions('bulletin.manage')
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateBulletinDto) {
    return this.bulletins.create(user.tenantId, user.userId, dto);
  }

  @Patch(':id')
  @Permissions('bulletin.manage')
  update(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: UpdateBulletinDto) {
    return this.bulletins.update(user.tenantId, id, dto);
  }

  @Delete(':id')
  @Permissions('bulletin.manage')
  remove(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.bulletins.remove(user.tenantId, id);
  }
}
