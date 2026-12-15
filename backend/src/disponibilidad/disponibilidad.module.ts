import { Module } from '@nestjs/common';
import { DisponibilidadController } from './disponibilidad.controller';
import { DisponibilidadService } from './disponibilidad.service';
import { ReservasLecturaService } from './reservas-lectura.service';

@Module({
  controllers: [DisponibilidadController],
  providers: [DisponibilidadService, ReservasLecturaService],
})
export class DisponibilidadModule {}
