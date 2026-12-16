import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { SuppliesService } from './supplies.service';

@Controller('supplies')
@UseGuards(JwtAuthGuard, RolesGuard)
export class SuppliesController {
  constructor(private readonly service: SuppliesService) {}

  @Get('items')
  @Roles('RECEPCIONISTA', 'ADMINISTRADOR')
  items() {
    return this.service.items();
  }

  @Post('items')
  @Roles('ADMINISTRADOR')
  createItem(@Body() body: unknown) {
    return this.service.createItem(body);
  }

  @Get('low-stock')
  @Roles('RECEPCIONISTA', 'ADMINISTRADOR')
  lowStock() {
    return this.service.lowStock();
  }

  @Get('rooms/:roomId/stock')
  @Roles('RECEPCIONISTA', 'ADMINISTRADOR')
  stock(@Param('roomId', ParseIntPipe) roomId: number) {
    return this.service.stockOfRoom(roomId);
  }

  @Put('rooms/:roomId/stock/:itemId')
  @Roles('ADMINISTRADOR')
  setStock(
    @Param('roomId', ParseIntPipe) roomId: number,
    @Param('itemId', ParseIntPipe) itemId: number,
    @Body() body: unknown,
  ) {
    return this.service.setStock(roomId, itemId, body);
  }
}
