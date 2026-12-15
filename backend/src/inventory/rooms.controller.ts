import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { RoomsService } from './rooms.service';

@Controller('rooms')
@UseGuards(JwtAuthGuard, RolesGuard)
export class RoomsController {
  constructor(private readonly service: RoomsService) {}

  @Get()
  @Roles('RECEPCIONISTA', 'ADMINISTRADOR')
  findAll(@Query('status') status?: string) {
    return this.service.findAll(status);
  }

  @Get(':id')
  @Roles('RECEPCIONISTA', 'ADMINISTRADOR')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.service.findOne(id);
  }

  @Post()
  @Roles('ADMINISTRADOR')
  create(@Body() body: unknown) {
    return this.service.create(body);
  }

  @Patch(':id')
  @Roles('ADMINISTRADOR')
  update(@Param('id', ParseIntPipe) id: number, @Body() body: unknown) {
    return this.service.update(id, body);
  }

  @Patch(':id/status')
  @Roles('RECEPCIONISTA', 'ADMINISTRADOR')
  setStatus(@Param('id', ParseIntPipe) id: number, @Body() body: unknown) {
    return this.service.setStatus(id, body);
  }

  @Delete(':id')
  @HttpCode(204)
  @Roles('ADMINISTRADOR')
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.service.remove(id);
  }
}
