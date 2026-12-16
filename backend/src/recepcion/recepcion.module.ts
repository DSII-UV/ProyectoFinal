import { Module } from '@nestjs/common';
import { ReservasModule } from '../reservas/reservas.module';
import { RecepcionController } from './recepcion.controller';
import { RecepcionService } from './recepcion.service';

@Module({
  imports: [ReservasModule],
  controllers: [RecepcionController],
  providers: [RecepcionService],
})
export class RecepcionModule {}
