import { Controller, Get, Param, ParseIntPipe, Query } from '@nestjs/common';
import { parseFiltros } from './catalogo.filtros';
import { CatalogoService } from './catalogo.service';

/**
 * RF-01 Catálogo. Es público: cualquiera (incluso sin iniciar sesión)
 * puede ver las habitaciones antes de reservar.
 */
@Controller('catalogo')
export class CatalogoController {
  constructor(private readonly catalogo: CatalogoService) {}

  @Get()
  listar(@Query() query: Record<string, unknown>) {
    return this.catalogo.listar(parseFiltros(query));
  }

  @Get(':id')
  detalle(@Param('id', ParseIntPipe) id: number) {
    return this.catalogo.detalle(id);
  }
}
