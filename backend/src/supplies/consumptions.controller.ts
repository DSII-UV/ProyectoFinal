import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { SuppliesService } from './supplies.service';

@Controller('consumptions')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('RECEPCIONISTA', 'ADMINISTRADOR')
export class ConsumptionsController {
  constructor(private readonly service: SuppliesService) {}

  @Post()
  consume(@Body() body: unknown) {
    return this.service.consume(body);
  }

  @Get()
  list(
    @Query('room_id') roomId?: string,
    @Query('reservation_id') reservationId?: string,
  ) {
    return this.service.consumptions(roomId, reservationId);
  }
}
