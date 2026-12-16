import { Controller, Get, Param, ParseUUIDPipe, Post, Res, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { config } from '../config';
import { IpCliente, UsuarioActual } from '../common/decorators';
import type { UsuarioSesion } from '../common/types';
import { PlantillaService } from './plantilla.service';

export const subida = () => FileInterceptor('archivo', { limits: { fileSize: config.uploadMaxMb * 1024 * 1024 } });

@Controller('plantilla')
export class PlantillaController {
  constructor(private readonly svc: PlantillaService) {}

  @Get('descargar')
  async descargar(@Res() res: Response) {
    const buf = await this.svc.generar();
    const fecha = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' }).format(new Date());
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="PLANTILLA_EXAMENES_MEDICOS_${fecha}.xlsx"`);
    res.send(buf);
  }

  @Get('cargas')
  historial(@UsuarioActual() u: UsuarioSesion) {
    return this.svc.historial(u);
  }

  @Post('previsualizar')
  @UseInterceptors(subida())
  previsualizar(@UploadedFile() archivo: Express.Multer.File, @UsuarioActual() u: UsuarioSesion, @IpCliente() ip: string) {
    return this.svc.previsualizar(archivo, u, ip);
  }

  @Post('cargas/:id/confirmar')
  confirmar(@Param('id', ParseUUIDPipe) id: string, @UsuarioActual() u: UsuarioSesion, @IpCliente() ip: string) {
    return this.svc.confirmar(id, u, ip);
  }

  @Post('cargas/:id/descartar')
  descartar(@Param('id', ParseUUIDPipe) id: string, @UsuarioActual() u: UsuarioSesion) {
    return this.svc.descartar(id, u);
  }
}
