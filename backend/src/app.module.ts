import { Module } from '@nestjs/common';
import { DatabaseModule } from './database/database.module';
import { HealthModule } from './health/health.module';
import { VersionController } from './version/version.controller';
import { AuthModule } from './auth/auth.module';
import { CatalogoModule } from './catalogo/catalogo.module';
import { InventoryModule } from './inventory/inventory.module';
import { ReservasModule } from './reservas/reservas.module';
import { DisponibilidadModule } from './disponibilidad/disponibilidad.module';
import { SuppliesModule } from './supplies/supplies.module';

@Module({
  imports: [
    DatabaseModule,
    AuthModule,
    HealthModule,
    CatalogoModule,
    InventoryModule,
    ReservasModule,
    DisponibilidadModule,
    SuppliesModule,
  ],
  controllers: [VersionController],
})
export class AppModule {}
