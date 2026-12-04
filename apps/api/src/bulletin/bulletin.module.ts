import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { RbacModule } from '../rbac/rbac.module';
import { BulletinController } from './bulletin.controller';
import { BulletinService } from './bulletin.service';

@Module({
  imports: [RbacModule, NotificationsModule],
  controllers: [BulletinController],
  providers: [BulletinService],
})
export class BulletinModule {}
