import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { AuthenticatedRequest } from '../auth/auth.types';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { ReservasService } from './reservas.service';

/**
 * RF-03 Reservas. Todas las rutas requieren sesión.
 * - Huésped: reserva a su nombre, ve y cancela solo sus reservas.
 * - Recepción y Administración: reservan para otros, ven todas y cambian estados.
 */
@Controller('reservas')
@UseGuards(JwtAuthGuard, RolesGuard)
export class ReservasController {
  constructor(private readonly reservas: ReservasService) {}

  @Post()
  crear(@Body() body: unknown, @Req() req: AuthenticatedRequest) {
    return this.reservas.crear(body, req.user);
  }

  @Get()
  listar(@Req() req: AuthenticatedRequest, @Query('estado') estado?: string) {
    return this.reservas.listar(req.user, estado);
  }

  @Get(':codigo')
  obtener(@Param('codigo') codigo: string, @Req() req: AuthenticatedRequest) {
    return this.reservas.obtener(codigo, req.user);
  }

  @Patch(':codigo/estado')
  @Roles('RECEPCIONISTA', 'ADMINISTRADOR')
  cambiarEstado(
    @Param('codigo') codigo: string,
    @Body() body: unknown,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.reservas.cambiarEstado(codigo, body, req.user);
  }

  @Patch(':codigo/cancelar')
  cancelar(@Param('codigo') codigo: string, @Req() req: AuthenticatedRequest) {
    return this.reservas.cancelar(codigo, req.user);
  }
}
