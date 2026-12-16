import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Prisma, TipoAlerta } from '@prisma/client';
import { config } from '../config';
import { PrismaService } from '../prisma/prisma.service';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { CorreoService } from '../correo/correo.service';
import { esAdmin, type UsuarioSesion } from '../common/types';
import { fechaISO, hoyColombia } from '../common/fechas';

export const ETIQUETA_ALERTA: Record<TipoAlerta, string> = {
  NO_REGISTRADO: 'No registrado por Hesego',
  NO_REPORTADO: 'No reportado por la IPS',
  NOMBRE_DIFERENTE: 'Identidad no coincide',
  TIPO_DIFERENTE: 'Tipo de examen distinto',
  FECHA_DIFERENTE: 'Fecha fuera de rango',
  CIUDAD_DIFERENTE: 'Ciudad distinta',
  CARGO_DIFERENTE: 'Cargo distinto',
  CONTRATO_DIFERENTE: 'Centro de costo distinto',
  EXAMEN_NO_SOLICITADO: 'Examen cobrado no solicitado',
  EXAMEN_NO_COBRADO: 'Examen solicitado no cobrado',
  TARIFA_DIFERENTE: 'Valor distinto a la tarifa',
  DOBLE_COBRO: 'Posible doble cobro',
};

@Injectable()
export class AlertasService {
  private readonly log = new Logger('Alertas');
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditoriaService,
    private readonly correo: CorreoService,
  ) {}

  private visibles(u: UsuarioSesion): Prisma.AlertaWhereInput {
    return esAdmin(u) ? {} : { solicitud: { creadoPorId: u.id, eliminado: false } };
  }

  async listar(u: UsuarioSesion, f: { estado?: string; tipo?: string; severidad?: string; q?: string; pagina?: string }) {
    const where: Prisma.AlertaWhereInput = { ...this.visibles(u) };
    if (f.estado === 'ABIERTA' || f.estado === 'RESUELTA') where.estado = f.estado;
    if (f.tipo && f.tipo in TipoAlerta) where.tipo = f.tipo as TipoAlerta;
    if (f.severidad && ['ALTA', 'MEDIA', 'BAJA'].includes(f.severidad)) where.severidad = f.severidad as 'ALTA';
    const q = f.q?.trim();
    if (q) where.AND = [{ OR: [{ mensaje: { contains: q, mode: 'insensitive' } }, { atencion: { documento: { contains: q } } }, { solicitud: { cedula: { contains: q } } }] }];
    const pagina = Math.max(Number(f.pagina) || 1, 1);
    const [total, items] = await Promise.all([
      this.prisma.alerta.count({ where }),
      this.prisma.alerta.findMany({
        where,
        include: {
          solicitud: { select: { id: true, consecutivo: true, nombre: true, cedula: true, creadoPor: { select: { nombre: true } } } },
          atencion: { select: { id: true, nombre: true, documento: true, comprobante: true, estado: true, informeId: true } },
        },
        orderBy: [{ estado: 'asc' }, { severidad: 'asc' }, { createdAt: 'desc' }],
        skip: (pagina - 1) * 50, take: 50,
      }),
    ]);
    return { total, pagina, tamano: 50, items };
  }

  async conteo(u: UsuarioSesion) {
    const g = await this.prisma.alerta.groupBy({ by: ['severidad'], where: { ...this.visibles(u), estado: 'ABIERTA' }, _count: true });
    return Object.fromEntries(g.map((x) => [x.severidad, x._count]));
  }

  async resolver(id: string, comentario: string, u: UsuarioSesion, ip: string) {
    const c = (comentario ?? '').trim();
    if (c.length < 5) throw new BadRequestException('Escriba un comentario sobre cómo se resolvió');
    const a = await this.prisma.alerta.findUnique({ where: { id } });
    if (!a) throw new NotFoundException('Alerta no encontrada');
    if (a.estado === 'RESUELTA') throw new BadRequestException('La alerta ya está resuelta');
    await this.prisma.alerta.update({ where: { id }, data: { estado: 'RESUELTA', resueltaPorId: u.id, resueltaEn: new Date(), comentario: c } });
    await this.audit.registrar({ usuarioId: u.id, accion: 'RESOLVER_ALERTA', entidad: 'alerta', entidadId: id, detalle: { tipo: a.tipo, comentario: c }, ip });
    return { ok: true };
  }

  /** Borra definitivamente alertas (p. ej. de pruebas). Solo el super administrador; queda copia en la auditoría. */
  async eliminar(ids: string[], motivo: string, u: UsuarioSesion, ip: string) {
    const m = (motivo ?? '').trim();
    if (m.length < 5) throw new BadRequestException('Indique el motivo de la eliminación');
    const unicos = [...new Set(Array.isArray(ids) ? ids.filter((x) => typeof x === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x)) : [])];
    if (!unicos.length) throw new BadRequestException('Seleccione al menos una alerta');
    if (unicos.length > 500) throw new BadRequestException('Elimine como máximo 500 alertas a la vez');
    return this.prisma.$transaction(async (tx) => {
      const alertas = await tx.alerta.findMany({ where: { id: { in: unicos } }, select: { id: true, tipo: true, estado: true, mensaje: true, solicitudId: true, atencionId: true } });
      if (!alertas.length) throw new NotFoundException('Alertas no encontradas');
      await tx.alerta.deleteMany({ where: { id: { in: alertas.map((a) => a.id) } } });
      await this.audit.registrar({ usuarioId: u.id, accion: 'ELIMINAR_ALERTAS', entidad: 'alerta', detalle: { motivo: m, total: alertas.length, alertas }, ip }, tx);
      return { eliminadas: alertas.length };
    });
  }

  /**
   * Notifica por correo un grupo de alertas: administradores y super administradores reciben todas;
   * cada usuario recibe las de las solicitudes que registró.
   */
  async notificar(alertaIds: string[], origen: string) {
    if (!alertaIds.length) return;
    try {
      const alertas = await this.prisma.alerta.findMany({
        where: { id: { in: alertaIds } },
        include: {
          solicitud: { select: { nombre: true, cedula: true, creadoPor: { select: { id: true, nombre: true, email: true, activo: true, rol: true } } } },
          atencion: { select: { nombre: true, documento: true } },
        },
      });
      const admins = await this.prisma.usuario.findMany({ where: { activo: true, rol: { in: ['ADMIN', 'SUPER_ADMIN'] } } });
      const destinos = new Map<string, { nombre: string; email: string; alertas: typeof alertas }>();
      for (const ad of admins) destinos.set(ad.id, { nombre: ad.nombre, email: ad.email, alertas: [...alertas] });
      for (const a of alertas) {
        const c = a.solicitud?.creadoPor;
        // Los administradores ya reciben todas las alertas
        if (!c || !c.activo || c.rol !== 'USUARIO') continue;
        if (!destinos.has(c.id)) destinos.set(c.id, { nombre: c.nombre, email: c.email, alertas: [] });
        destinos.get(c.id)!.alertas.push(a);
      }
      for (const d of destinos.values()) {
        if (!d.alertas.length) continue;
        await this.correo.enviarResumenAlertas({
          destinatario: d,
          origen,
          alertas: d.alertas.map((a) => ({
            tipo: ETIQUETA_ALERTA[a.tipo], severidad: a.severidad, mensaje: `${ETIQUETA_ALERTA[a.tipo]}: ${a.mensaje}`,
            persona: a.solicitud?.nombre ?? a.atencion?.nombre, cedula: a.solicitud?.cedula ?? a.atencion?.documento,
          })),
        });
      }
      await this.prisma.alerta.updateMany({ where: { id: { in: alertaIds } }, data: { notificadaEn: new Date() } });
    } catch (e) {
      this.log.error(`No se pudieron notificar alertas: ${(e as Error).message}`);
    }
  }

  /** Marca como NO_REPORTADO las solicitudes cuya cita pasó hace más de N días sin aparecer en un informe. */
  async revisarNoReportadas(): Promise<number> {
    const limite = new Date(hoyColombia().getTime() - config.cruce.noReportadoDias * 86_400_000);
    const vencidas = await this.prisma.solicitud.findMany({
      where: { eliminado: false, estadoCruce: 'PENDIENTE', fechaCita: { lte: limite } },
      include: { tipoExamen: true },
    });
    const ids: string[] = [];
    for (const s of vencidas) {
      await this.prisma.$transaction(async (tx) => {
        await tx.solicitud.update({ where: { id: s.id }, data: { estadoCruce: 'NO_REPORTADO' } });
        const a = await tx.alerta.create({
          data: {
            tipo: 'NO_REPORTADO', severidad: 'MEDIA', solicitudId: s.id,
            mensaje: `La IPS no ha reportado la atención de ${s.nombre} (CC ${s.cedula}, ${s.tipoExamen.nombre}) con cita el ${fechaISO(s.fechaCita)}`,
            detalle: { fechaCita: fechaISO(s.fechaCita), dias: config.cruce.noReportadoDias },
          },
        });
        ids.push(a.id);
      });
    }
    if (ids.length) {
      await this.audit.registrar({ accion: 'REVISION_NO_REPORTADAS', entidad: 'solicitud', detalle: { marcadas: ids.length } });
      await this.notificar(ids, 'La revisión diaria de solicitudes no reportadas por la IPS');
    }
    return ids.length;
  }
}
