import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { RbacModule } from '../rbac/rbac.module';
import { AdminAssetAllocationsController } from '../admin/assets/admin-asset-allocations.controller';
import { AdminAssetCategoriesController } from '../admin/assets/admin-asset-categories.controller';
import { AdminAssetOperationsController } from '../admin/assets/admin-asset-operations.controller';
import { AdminAssetsController } from '../admin/assets/admin-assets.controller';
import { AssetAllocationsController } from './asset-allocations.controller';
import { AssetAllocationsService } from './asset-allocations.service';
import { AssetCategoriesController } from './asset-categories.controller';
import { AssetCategoriesService } from './asset-categories.service';
import { AssetMaintenanceService } from './asset-maintenance.service';
import { AssetOperationsController } from './asset-operations.controller';
import { AssetReportsService } from './asset-reports.service';
import { AssetRequestsService } from './asset-requests.service';
import { AssetSelfService } from './asset-self.service';
import { AssetSheetService } from './asset-sheet.service';
import { AssetSupport } from './asset-support.service';
import { AssetsSelfController } from './assets-self.controller';
import { AssetsController } from './assets.controller';
import { AssetsService } from './assets.service';

@Module({
  imports: [RbacModule, NotificationsModule],
  // Literal routes such as assets/me and assets/requests must register before assets/:id.
  controllers: [
    AssetsSelfController,
    AssetCategoriesController,
    AssetOperationsController,
    AssetAllocationsController,
    AssetsController,
    // Admin routes (admin/assets/...): literal routes first, then the :id routes.
    AdminAssetCategoriesController,
    AdminAssetOperationsController,
    AdminAssetAllocationsController,
    AdminAssetsController,
  ],
  providers: [
    AssetSupport,
    AssetCategoriesService,
    AssetMaintenanceService,
    AssetAllocationsService,
    AssetRequestsService,
    AssetReportsService,
    AssetSelfService,
    AssetsService,
    AssetSheetService,
  ],
})
export class AssetsModule {}
