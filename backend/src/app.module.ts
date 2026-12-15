import { Module } from '@nestjs/common';
import { DatabaseModule } from './database/database.module';
import { HealthModule } from './health/health.module';
import { VersionController } from './version/version.controller';
import { AuthModule } from './auth/auth.module';
import { CatalogoModule } from './catalogo/catalogo.module';
import { InventoryModule } from './inventory/inventory.module';

@Module({
  imports: [
    DatabaseModule,
    AuthModule,
    HealthModule,
    CatalogoModule,
    InventoryModule,
  ],
  controllers: [VersionController],
})
export class AppModule {}
