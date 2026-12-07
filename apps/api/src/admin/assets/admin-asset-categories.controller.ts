// Admin-only copy of assets/asset-categories.controller.ts. Same behaviour; admin route prefix and admin.* permission.
import { Body, Controller, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { CurrentUser, type AuthUser } from '../../auth/current-user.decorator';
import { Permissions } from '../../rbac/permissions.decorator';
import { PermissionsGuard } from '../../rbac/permissions.guard';
import { AssetCategoriesService } from '../../assets/asset-categories.service';
import { CreateAssetCategoryDto, UpdateAssetCategoryDto } from '../../assets/dto/assets.dto';

/** Registered before AssetsController so `assets/categories` is not read as an asset id. */
@Controller('admin/assets/categories')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class AdminAssetCategoriesController {
  constructor(private readonly categories: AssetCategoriesService) {}

  @Get()
  @Permissions('admin.assets.manage')
  active(@CurrentUser() user: AuthUser) {
    return this.categories.listActive(user.tenantId);
  }

  @Get('all')
  @Permissions('admin.assets.manage')
  all(@CurrentUser() user: AuthUser) {
    return this.categories.listAll(user.tenantId);
  }

  @Post()
  @Permissions('admin.assets.manage')
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateAssetCategoryDto) {
    return this.categories.create(user.tenantId, user.userId, dto);
  }

  @Patch(':id')
  @Permissions('admin.assets.manage')
  update(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: UpdateAssetCategoryDto,
  ) {
    return this.categories.update(user.tenantId, user.userId, id, dto);
  }
}
