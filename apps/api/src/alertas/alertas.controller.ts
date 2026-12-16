import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { IpCliente, Roles, UsuarioActual } from '../common/decorators';
import type { UsuarioSesion } from '../common/types';
import { AlertasService, ETIQUETA_ALERTA } from './alertas.service';

@Controller('alertas')
export class AlertasController {
  constructor(private readonly svc: AlertasService) {}

  @Get()
  listar(@UsuarioActual() u: UsuarioSesion, @Query() f: Record<string, string>) {
    return this.svc.listar(u, f);
  }

  @Get('conteo')
  conteo(@UsuarioActual() u: UsuarioSesion) {
    return this.svc.conteo(u);
  }

  @Get('tipos')
  tipos() {
    return ETIQUETA_ALERTA;
  }

  @Roles('ADMIN', 'SUPER_ADMIN') @Post(':id/resolver')
  resolver(@Param('id', ParseUUIDPipe) id: string, @Body('comentario') comentario: string, @UsuarioActual() u: UsuarioSesion, @IpCliente() ip: string) {
    return this.svc.resolver(id, comentario, u, ip);
  }

  @Roles('ADMIN', 'SUPER_ADMIN') @Post('revisar-no-reportadas')
  async revisar() {
    return { marcadas: await this.svc.revisarNoReportadas() };
  }
}
