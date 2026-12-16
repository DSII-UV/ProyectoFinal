import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { hoyColombia, parseFiltros } from '../catalogo/catalogo.filtros';
import { parseMes } from './calendario';
import { DisponibilidadService } from './disponibilidad.service';

@Controller('disponibilidad')
export class DisponibilidadController {
  constructor(private readonly disponibilidad: DisponibilidadService) {}

  /**
   * RF-02 · Habitaciones libres por rango de fechas. Pública: no muestra
   * datos de huéspedes, solo qué habitaciones se pueden reservar.
   * GET /disponibilidad?llegada=2026-12-20&salida=2026-12-23[&tipoId=2][&huespedes=2]
   */
  @Get()
  libres(@Query() query: Record<string, unknown>) {
    return this.disponibilidad.libres(parseFiltros(query));
  }

  /**
   * RF-02 · Calendario mensual de ocupación. Solo recepción y administración.
   * GET /disponibilidad/calendario?mes=2026-12
   */
  @Get('calendario')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('RECEPCIONISTA', 'ADMINISTRADOR')
  calendario(@Query('mes') mes?: string) {
    const hoy = hoyColombia();
    return this.disponibilidad.calendario(parseMes(mes, hoy), hoy);
  }
}
