import { Controller, Get, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import * as ExcelJS from 'exceljs';
import { PrismaService } from '../prisma/prisma.service';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { IpCliente, Roles, UsuarioActual } from '../common/decorators';
import type { UsuarioSesion } from '../common/types';
import { fechaISO, parsearFecha } from '../common/fechas';
import { ETIQUETA_ALERTA } from '../alertas/alertas.service';

type Col = { titulo: string; ancho?: number };

/** Exportación de datos a Excel: exclusiva del super admin y siempre auditada. */
@Roles('SUPER_ADMIN')
@Controller('exportar')
export class ExportarController {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditoriaService) {}

  private async enviar(res: Response, nombre: string, hojas: { nombre: string; cols: Col[]; filas: unknown[][] }[]) {
    const wb = new ExcelJS.Workbook();
    for (const h of hojas) {
      const ws = wb.addWorksheet(h.nombre, { views: [{ state: 'frozen', ySplit: 1 }] });
      ws.addRow(h.cols.map((c) => c.titulo));
      ws.getRow(1).eachCell((c) => {
        c.font = { name: 'Arial', bold: true, color: { argb: 'FFFFFFFF' } };
        c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0E4A57' } };
        c.alignment = { vertical: 'middle', wrapText: true };
      });
      h.cols.forEach((c, i) => (ws.getColumn(i + 1).width = c.ancho ?? 18));
      for (const f of h.filas) ws.addRow(f);
      ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: h.cols.length } };
    }
    const fecha = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' }).format(new Date());
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${nombre}_${fecha}.xlsx"`);
    res.send(Buffer.from(await wb.xlsx.writeBuffer()));
  }

  @Get('solicitudes')
  async solicitudes(@Query() q: { desde?: string; hasta?: string }, @Res() res: Response, @UsuarioActual() u: UsuarioSesion, @IpCliente() ip: string) {
    const desde = parsearFecha(q.desde); const hasta = parsearFecha(q.hasta);
    const items = await this.prisma.solicitud.findMany({
      where: desde || hasta ? { fechaCita: { gte: desde ?? undefined, lte: hasta ?? undefined } } : {},
      include: {
        sedeContrato: true, cargo: true, tipoExamen: true, ciudad: true, sedeIps: true, creadoPor: { select: { nombre: true } },
        examenes: { where: { activo: true }, include: { examen: true } },
        atenciones: { select: { comprobante: true, total: true, estado: true }, where: { estado: { not: 'RECHAZADO' } } },
      },
      orderBy: { consecutivo: 'asc' },
    });
    await this.audit.registrar({ usuarioId: u.id, accion: 'EXPORTAR', entidad: 'solicitud', detalle: { filas: items.length, desde: q.desde, hasta: q.hasta }, ip });
    const cols: Col[] = ['#', 'Cédula', 'Nombre', 'Correo', 'Celular', 'Centro de costo', 'Sede-contrato', 'Cargo', 'Tipo de examen', 'Ciudad', 'Sede IPS', 'Fecha cita', 'Hora', 'Exámenes solicitados', 'Estado cruce', 'Comprobante IPS', 'Valor IPS', 'Aptitud', 'Contratado', 'Fecha ingreso', 'Observaciones', 'Registrado por', 'Origen', 'Correo enviado', 'Eliminada', 'Motivo eliminación', 'Creada']
      .map((titulo) => ({ titulo, ancho: ['Nombre', 'Sede-contrato', 'Exámenes solicitados', 'Observaciones'].includes(titulo) ? 36 : 16 }));
    const filas = items.map((s) => [
      s.consecutivo, s.cedula, s.nombre, s.correo, s.celular, s.sedeContrato.codigo, s.sedeContrato.nombre, s.cargo.nombre, s.tipoExamen.nombre,
      s.ciudad.nombre, s.sedeIps.nombre, fechaISO(s.fechaCita), s.horaCita, s.examenes.map((e) => e.examen.nombre).join(', '), s.estadoCruce,
      s.atenciones.map((a) => a.comprobante).join(', '), s.atenciones.reduce((t, a) => t + a.total, 0) || null,
      s.aptitud ?? '', s.contratado === null ? '' : s.contratado ? 'SÍ' : 'NO', fechaISO(s.fechaIngreso), s.resultadoObs ?? '',
      s.creadoPor.nombre, s.origen, s.correoEstado, s.eliminado ? 'SÍ' : 'NO', s.eliminadoMotivo ?? '', s.createdAt,
    ]);
    return this.enviar(res, 'SOLICITUDES_EXAMENES', [{ nombre: 'Solicitudes', cols, filas }]);
  }

  @Get('cruce')
  async cruce(@Res() res: Response, @UsuarioActual() u: UsuarioSesion, @IpCliente() ip: string) {
    const items = await this.prisma.atencionIps.findMany({
      include: { informe: { select: { archivoNombre: true } }, solicitud: { select: { consecutivo: true, nombre: true } }, alertas: { select: { tipo: true, estado: true } } },
      orderBy: [{ createdAt: 'desc' }, { filaExcel: 'asc' }],
    });
    await this.audit.registrar({ usuarioId: u.id, accion: 'EXPORTAR', entidad: 'atencion_ips', detalle: { filas: items.length }, ip });
    const cols: Col[] = ['Informe', 'Fila', 'Documento', 'Comprobante', 'Fecha', 'Nombre IPS', 'Empresa', 'Centro de costo', 'Ciudad', 'Ocupación', 'Tipo de examen', 'Valor', 'Estado', 'Solicitud #', 'Nombre Hesego', 'Alertas abiertas', 'Verificación']
      .map((titulo) => ({ titulo, ancho: ['Informe', 'Empresa', 'Nombre IPS', 'Nombre Hesego', 'Alertas abiertas'].includes(titulo) ? 34 : 15 }));
    const filas = items.map((a) => [
      a.informe.archivoNombre, a.filaExcel, a.documento, a.comprobante, fechaISO(a.fecha), a.nombre, a.empresa, a.centroCosto ?? '', a.ciudad, a.ocupacion ?? '',
      a.tipoExamen, a.total, a.estado, a.solicitud?.consecutivo ?? '', a.solicitud?.nombre ?? '',
      a.alertas.filter((x) => x.estado === 'ABIERTA').map((x) => ETIQUETA_ALERTA[x.tipo]).join(', '), a.verificacionObs ?? '',
    ]);
    return this.enviar(res, 'CRUCE_IPS', [{ nombre: 'Cruce', cols, filas }]);
  }

  @Get('alertas')
  async alertas(@Res() res: Response, @UsuarioActual() u: UsuarioSesion, @IpCliente() ip: string) {
    const items = await this.prisma.alerta.findMany({
      include: { solicitud: { select: { consecutivo: true, cedula: true, nombre: true } }, atencion: { select: { documento: true, nombre: true, comprobante: true } } },
      orderBy: { createdAt: 'desc' },
    });
    await this.audit.registrar({ usuarioId: u.id, accion: 'EXPORTAR', entidad: 'alerta', detalle: { filas: items.length }, ip });
    const cols: Col[] = [
      { titulo: 'Fecha', ancho: 20 }, { titulo: 'Tipo', ancho: 28 }, { titulo: 'Severidad' }, { titulo: 'Estado' }, { titulo: 'Cédula' },
      { titulo: 'Nombre', ancho: 34 }, { titulo: 'Solicitud #' }, { titulo: 'Comprobante IPS' }, { titulo: 'Mensaje', ancho: 80 }, { titulo: 'Resolución', ancho: 50 },
    ];
    const filas = items.map((a) => [
      a.createdAt, ETIQUETA_ALERTA[a.tipo], a.severidad, a.estado, a.solicitud?.cedula ?? a.atencion?.documento ?? '',
      a.solicitud?.nombre ?? a.atencion?.nombre ?? '', a.solicitud?.consecutivo ?? '', a.atencion?.comprobante ?? '', a.mensaje, a.comentario ?? '',
    ]);
    return this.enviar(res, 'ALERTAS', [{ nombre: 'Alertas', cols, filas }]);
  }

  @Get('auditoria')
  async auditoria(@Query() q: { desde?: string; hasta?: string }, @Res() res: Response, @UsuarioActual() u: UsuarioSesion, @IpCliente() ip: string) {
    const desde = parsearFecha(q.desde); const hasta = parsearFecha(q.hasta);
    const items = await this.prisma.auditoria.findMany({
      where: desde || hasta ? { createdAt: { gte: desde ?? undefined, lt: hasta ? new Date(hasta.getTime() + 86_400_000) : undefined } } : {},
      include: { usuario: { select: { nombre: true, email: true } } },
      orderBy: { createdAt: 'desc' },
      take: 50_000,
    });
    await this.audit.registrar({ usuarioId: u.id, accion: 'EXPORTAR', entidad: 'auditoria', detalle: { filas: items.length }, ip });
    const cols: Col[] = [{ titulo: 'Fecha', ancho: 22 }, { titulo: 'Usuario', ancho: 28 }, { titulo: 'Correo', ancho: 30 }, { titulo: 'Acción', ancho: 22 }, { titulo: 'Entidad', ancho: 18 }, { titulo: 'Id', ancho: 38 }, { titulo: 'IP' }, { titulo: 'Detalle', ancho: 100 }];
    const filas = items.map((a) => [a.createdAt, a.usuario?.nombre ?? 'Sistema', a.usuario?.email ?? '', a.accion, a.entidad, a.entidadId ?? '', a.ip ?? '', a.detalle ? JSON.stringify(a.detalle) : '']);
    return this.enviar(res, 'AUDITORIA', [{ nombre: 'Auditoría', cols, filas }]);
  }
}
