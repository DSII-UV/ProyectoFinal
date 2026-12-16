import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import type { AuthenticatedRequest } from '../auth/auth.types';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { cuentaPdf } from './cuenta-pdf';
import { RecepcionService } from './recepcion.service';

@Controller('recepcion')
@UseGuards(JwtAuthGuard, RolesGuard)
export class RecepcionController {
  constructor(private readonly service: RecepcionService) {}

  @Post(':codigo/check-in')
  @Roles('RECEPCIONISTA', 'ADMINISTRADOR')
  checkIn(@Param('codigo') codigo: string, @Req() req: AuthenticatedRequest) {
    return this.service.checkIn(codigo, req.user);
  }

  @Post(':codigo/check-out')
  @Roles('RECEPCIONISTA', 'ADMINISTRADOR')
  checkOut(@Param('codigo') codigo: string, @Req() req: AuthenticatedRequest) {
    return this.service.checkOut(codigo, req.user);
  }

  @Patch(':codigo/habitacion')
  @Roles('RECEPCIONISTA', 'ADMINISTRADOR')
  cambiarHabitacion(
    @Param('codigo') codigo: string,
    @Body() body: unknown,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.service.cambiarHabitacion(codigo, body, req.user);
  }

  /** El huésped también puede ver la cuenta de sus propias reservas. */
  @Get(':codigo/cuenta')
  cuenta(@Param('codigo') codigo: string, @Req() req: AuthenticatedRequest) {
    return this.service.cuenta(codigo, req.user);
  }

  @Get(':codigo/cuenta.pdf')
  async cuentaPdf(
    @Param('codigo') codigo: string,
    @Req() req: AuthenticatedRequest,
    @Res() res: Response,
  ): Promise<void> {
    const cuenta = await this.service.cuenta(codigo, req.user);
    const pdf = await cuentaPdf(cuenta);
    res
      .type('application/pdf')
      .setHeader(
        'Content-Disposition',
        `attachment; filename="cuenta-${cuenta.reserva.codigo}.pdf"`,
      )
      .send(pdf);
  }
}
