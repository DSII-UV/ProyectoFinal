import { Module } from '@nestjs/common';
import { ReservasController } from './reservas.controller';
import { ReservasService } from './reservas.service';

@Module({
  controllers: [ReservasController],
  providers: [ReservasService],
  // Recepción (RF-06) usa ReservasService para el check-in y el check-out.
  exports: [ReservasService],
})
export class ReservasModule {}
