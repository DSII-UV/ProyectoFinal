import { Module } from '@nestjs/common';
import { ConsumptionsController } from './consumptions.controller';
import { SuppliesController } from './supplies.controller';
import { SuppliesService } from './supplies.service';

@Module({
  controllers: [SuppliesController, ConsumptionsController],
  providers: [SuppliesService],
  exports: [SuppliesService],
})
export class SuppliesModule {}
