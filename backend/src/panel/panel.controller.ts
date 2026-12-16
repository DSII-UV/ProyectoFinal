import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { PanelService } from './panel.service';

@Controller('panel')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMINISTRADOR')
export class PanelController {
  constructor(private readonly service: PanelService) {}

  /** GET /panel?mes=AAAA-MM (por defecto el mes actual). */
  @Get()
  panel(@Query('mes') mes?: string) {
    return this.service.panel(mes);
  }
}
