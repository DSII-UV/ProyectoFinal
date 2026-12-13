import { Module } from '@nestjs/common';
import { DatabaseModule } from './database/database.module';
import { HealthModule } from './health/health.module';
import { VersionController } from './version/version.controller';

@Module({
  imports: [DatabaseModule, HealthModule],
  controllers: [VersionController],
})
export class AppModule {}
