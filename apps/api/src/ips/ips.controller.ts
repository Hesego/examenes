import { Body, Controller, Get, Param, ParseUUIDPipe, Post, UploadedFile, UseInterceptors } from '@nestjs/common';
import { IpCliente, Roles, UsuarioActual } from '../common/decorators';
import type { UsuarioSesion } from '../common/types';
import { subida } from '../plantilla/plantilla.controller';
import { IpsService } from './ips.service';

@Roles('ADMIN', 'SUPER_ADMIN')
@Controller('ips')
export class IpsController {
  constructor(private readonly svc: IpsService) {}

  @Get('informes')
  listar() {
    return this.svc.listarInformes();
  }

  @Get('informes/:id')
  obtener(@Param('id', ParseUUIDPipe) id: string) {
    return this.svc.obtenerInforme(id);
  }

  @Post('informes')
  @UseInterceptors(subida())
  importar(@UploadedFile() archivo: Express.Multer.File, @UsuarioActual() u: UsuarioSesion, @IpCliente() ip: string) {
    return this.svc.importar(archivo, u, ip);
  }

  @Post('informes/:id/recruzar')
  recruzar(@Param('id', ParseUUIDPipe) id: string, @UsuarioActual() u: UsuarioSesion, @IpCliente() ip: string) {
    return this.svc.recruzar(id, u, ip);
  }

  @Roles('SUPER_ADMIN') @Post('informes/:id/eliminar')
  eliminar(@Param('id', ParseUUIDPipe) id: string, @Body('motivo') motivo: string, @UsuarioActual() u: UsuarioSesion, @IpCliente() ip: string) {
    return this.svc.eliminarInforme(id, motivo, u, ip);
  }

  @Get('atenciones/:id')
  atencion(@Param('id', ParseUUIDPipe) id: string) {
    return this.svc.obtenerAtencion(id);
  }

  @Post('atenciones/:id/verificar')
  verificar(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() b: { decision: 'CONFIRMAR' | 'RECHAZAR'; comentario: string },
    @UsuarioActual() u: UsuarioSesion, @IpCliente() ip: string,
  ) {
    return this.svc.verificar(id, b.decision === 'RECHAZAR' ? 'RECHAZAR' : 'CONFIRMAR', b.comentario, u, ip);
  }

  @Post('atenciones/:id/vincular')
  vincular(@Param('id', ParseUUIDPipe) id: string, @Body('solicitudId', ParseUUIDPipe) solicitudId: string, @UsuarioActual() u: UsuarioSesion, @IpCliente() ip: string) {
    return this.svc.vincular(id, solicitudId, u, ip);
  }
}
