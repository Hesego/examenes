import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Put, Query } from '@nestjs/common';
import { IpCliente, Roles, UsuarioActual } from '../common/decorators';
import type { UsuarioSesion } from '../common/types';
import { FiltrosSolicitud, SolicitudesService } from './solicitudes.service';
import type { EntradaSolicitud } from './validacion';

function entrada(b: Record<string, unknown>): EntradaSolicitud {
  const id = (k: string) => (typeof b[k] === 'string' && b[k] ? (b[k] as string) : null);
  return {
    cedula: b.cedula, nombre: b.nombre, correo: b.correo, celular: b.celular,
    sedeContratoId: id('sedeContratoId'), cargoId: id('cargoId'), tipoExamenId: id('tipoExamenId'), sedeIpsId: id('sedeIpsId'),
    fechaCita: b.fechaCita, horaCita: b.horaCita, indicaciones: b.indicaciones,
    examenIds: Array.isArray(b.examenIds) ? b.examenIds.filter((x): x is string => typeof x === 'string') : [],
  };
}

@Controller('solicitudes')
export class SolicitudesController {
  constructor(private readonly svc: SolicitudesService) {}

  @Get()
  listar(@UsuarioActual() u: UsuarioSesion, @Query() f: FiltrosSolicitud) {
    return this.svc.listar(u, f);
  }

  @Get(':id')
  obtener(@Param('id', ParseUUIDPipe) id: string, @UsuarioActual() u: UsuarioSesion) {
    return this.svc.obtener(id, u);
  }

  @Post()
  crear(@Body() b: Record<string, unknown>, @UsuarioActual() u: UsuarioSesion, @IpCliente() ip: string) {
    return this.svc.crear(entrada(b), u, ip);
  }

  @Put(':id')
  editar(@Param('id', ParseUUIDPipe) id: string, @Body() b: Record<string, unknown>, @UsuarioActual() u: UsuarioSesion, @IpCliente() ip: string) {
    return this.svc.editar(id, entrada(b), u, ip);
  }

  @Roles('ADMIN', 'SUPER_ADMIN') @Post(':id/eliminar')
  eliminar(@Param('id', ParseUUIDPipe) id: string, @Body('motivo') motivo: string, @UsuarioActual() u: UsuarioSesion, @IpCliente() ip: string) {
    return this.svc.eliminar(id, motivo, u, ip);
  }

  @Roles('ADMIN', 'SUPER_ADMIN') @Post(':id/restaurar')
  restaurar(@Param('id', ParseUUIDPipe) id: string, @UsuarioActual() u: UsuarioSesion, @IpCliente() ip: string) {
    return this.svc.restaurar(id, u, ip);
  }

  @Roles('ADMIN', 'SUPER_ADMIN') @Patch(':id/resultado')
  resultado(@Param('id', ParseUUIDPipe) id: string, @Body() b: Record<string, never>, @UsuarioActual() u: UsuarioSesion, @IpCliente() ip: string) {
    return this.svc.registrarResultado(id, b, u, ip);
  }

  @Post(':id/reenviar-correo')
  reenviar(@Param('id', ParseUUIDPipe) id: string, @UsuarioActual() u: UsuarioSesion, @IpCliente() ip: string) {
    return this.svc.reenviarCorreo(id, u, ip);
  }
}
