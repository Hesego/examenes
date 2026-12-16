import { BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Aptitud, EstadoCruce, OrigenSolicitud, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { CorreoService } from '../correo/correo.service';
import { esAdmin, type UsuarioSesion } from '../common/types';
import { fechaISO, parsearFecha } from '../common/fechas';
import { CatalogosActivos, EntradaSolicitud, SolicitudValida, validarSolicitud } from './validacion';

export const INCLUDE_SOLICITUD = {
  sedeContrato: true, cargo: true, tipoExamen: true, ciudad: true, sedeIps: true,
  examenes: { where: { activo: true }, include: { examen: true } },
  creadoPor: { select: { id: true, nombre: true, email: true } },
} satisfies Prisma.SolicitudInclude;

export interface FiltrosSolicitud {
  q?: string;
  estado?: string;
  desde?: string;
  hasta?: string;
  creadoPor?: string;
  eliminadas?: string;
  /** "pendiente": conciliadas/verificadas sin resultado completo; "registrado": con resultado */
  resultado?: string;
  pagina?: string;
  tamano?: string;
}

/** Estados en los que el usuario todavía puede editar su registro. */
const EDITABLE_USUARIO: EstadoCruce[] = ['PENDIENTE', 'NO_REPORTADO'];

@Injectable()
export class SolicitudesService {
  private readonly log = new Logger('Solicitudes');
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditoriaService,
    private readonly correo: CorreoService,
  ) {}

  async catalogosActivos(): Promise<CatalogosActivos> {
    const [sc, ca, te, ex, si] = await Promise.all([
      this.prisma.sedeContrato.findMany({ where: { activo: true }, select: { id: true } }),
      this.prisma.cargo.findMany({ where: { activo: true }, select: { id: true } }),
      this.prisma.tipoExamen.findMany({ where: { activo: true }, select: { id: true } }),
      this.prisma.examen.findMany({ where: { activo: true }, select: { id: true } }),
      this.prisma.sedeIps.findMany({ where: { activo: true, ciudad: { activo: true } }, select: { id: true, ciudadId: true } }),
    ]);
    return {
      sedesContrato: new Set(sc.map((x) => x.id)),
      cargos: new Set(ca.map((x) => x.id)),
      tiposExamen: new Set(te.map((x) => x.id)),
      examenes: new Set(ex.map((x) => x.id)),
      sedesIps: new Map(si.map((x) => [x.id, x.ciudadId])),
    };
  }

  /** ¿Ya existe una solicitud activa con la misma cédula, tipo de examen y fecha de cita? */
  async existeDuplicado(v: Pick<SolicitudValida, 'cedula' | 'tipoExamenId' | 'fechaCita'>, excluirId?: string) {
    return this.prisma.solicitud.findFirst({
      where: { cedula: v.cedula, tipoExamenId: v.tipoExamenId, fechaCita: v.fechaCita, eliminado: false, id: excluirId ? { not: excluirId } : undefined },
      select: { id: true, consecutivo: true },
    });
  }

  async listar(u: UsuarioSesion, f: FiltrosSolicitud) {
    const tamano = Math.min(Math.max(Number(f.tamano) || 25, 1), 200);
    const pagina = Math.max(Number(f.pagina) || 1, 1);
    const where: Prisma.SolicitudWhereInput = { eliminado: esAdmin(u) && f.eliminadas === '1' ? true : false };
    if (!esAdmin(u)) where.creadoPorId = u.id;
    else if (f.creadoPor) where.creadoPorId = f.creadoPor;
    if (f.estado && f.estado in EstadoCruce) where.estadoCruce = f.estado as EstadoCruce;
    if (f.resultado === 'pendiente' || f.resultado === 'registrado') {
      where.estadoCruce = { in: ['CONCILIADO', 'VERIFICADO'] };
      const pendiente: Prisma.SolicitudWhereInput = { OR: [{ aptitud: null }, { contratado: null, aptitud: { not: 'NO_APTO' } }] };
      where.AND = [f.resultado === 'pendiente' ? pendiente : { NOT: pendiente }];
    }
    const desde = parsearFecha(f.desde);
    const hasta = parsearFecha(f.hasta);
    if (desde || hasta) where.fechaCita = { gte: desde ?? undefined, lte: hasta ?? undefined };
    const q = f.q?.trim();
    if (q) {
      where.OR = [
        { cedula: { contains: q.replace(/\D/g, '') || q } },
        { nombre: { contains: q, mode: 'insensitive' } },
        { correo: { contains: q, mode: 'insensitive' } },
      ];
    }
    const [total, items] = await Promise.all([
      this.prisma.solicitud.count({ where }),
      this.prisma.solicitud.findMany({
        where, include: INCLUDE_SOLICITUD, orderBy: [{ fechaCita: 'desc' }, { consecutivo: 'desc' }],
        skip: (pagina - 1) * tamano, take: tamano,
      }),
    ]);
    return { total, pagina, tamano, items };
  }

  async obtener(id: string, u: UsuarioSesion) {
    const s = await this.prisma.solicitud.findUnique({
      where: { id },
      include: {
        ...INCLUDE_SOLICITUD,
        atenciones: { include: { informe: { select: { id: true, archivoNombre: true, createdAt: true } } }, orderBy: { createdAt: 'desc' } },
        alertas: { orderBy: { createdAt: 'desc' } },
      },
    });
    if (!s || (!esAdmin(u) && (s.creadoPorId !== u.id || s.eliminado))) throw new NotFoundException('Solicitud no encontrada');
    const historial = esAdmin(u)
      ? await this.prisma.auditoria.findMany({
          where: { entidad: 'solicitud', entidadId: id },
          include: { usuario: { select: { nombre: true } } },
          orderBy: { createdAt: 'desc' },
          take: 50,
        })
      : [];
    return { ...s, historial: historial.map((h) => ({ ...h, id: h.id.toString() })) };
  }

  async crear(entrada: EntradaSolicitud, u: UsuarioSesion, ip: string) {
    const { valor, errores } = validarSolicitud(entrada, await this.catalogosActivos());
    if (!valor) throw new BadRequestException({ message: errores.join('. '), errores });
    const dup = await this.existeDuplicado(valor);
    if (dup) throw new BadRequestException(`Ya existe la solicitud #${dup.consecutivo} para esta cédula, tipo de examen y fecha`);
    const s = await this.prisma.$transaction(async (tx) => {
      const creada = await this.insertar(tx, valor, u.id, 'FORMULARIO', null);
      await this.audit.registrar({ usuarioId: u.id, accion: 'CREAR', entidad: 'solicitud', entidadId: creada.id, detalle: this.resumen(valor), ip }, tx);
      return creada;
    });
    void this.enviarCorreo(s.id);
    return this.prisma.solicitud.findUniqueOrThrow({ where: { id: s.id }, include: INCLUDE_SOLICITUD });
  }

  /** Inserta una solicitud ya validada (usado también por la carga masiva). */
  async insertar(tx: Prisma.TransactionClient, v: SolicitudValida, usuarioId: string, origen: OrigenSolicitud, cargaId: string | null) {
    return tx.solicitud.create({
      data: {
        cedula: v.cedula, nombre: v.nombre, correo: v.correo, celular: v.celular,
        sedeContratoId: v.sedeContratoId, cargoId: v.cargoId, tipoExamenId: v.tipoExamenId,
        sedeIpsId: v.sedeIpsId, ciudadId: v.ciudadId, fechaCita: v.fechaCita, horaCita: v.horaCita,
        indicaciones: v.indicaciones, origen, cargaId, creadoPorId: usuarioId,
        examenes: { create: v.examenIds.map((examenId) => ({ examenId })) },
      },
    });
  }

  async editar(id: string, entrada: EntradaSolicitud, u: UsuarioSesion, ip: string) {
    const actual = await this.prisma.solicitud.findUnique({ where: { id }, include: { examenes: true } });
    if (!actual || actual.eliminado) throw new NotFoundException('Solicitud no encontrada');
    if (!esAdmin(u)) {
      if (actual.creadoPorId !== u.id) throw new NotFoundException('Solicitud no encontrada');
      if (!EDITABLE_USUARIO.includes(actual.estadoCruce)) {
        throw new ForbiddenException('La solicitud ya fue cruzada con la IPS; solo un administrador puede modificarla');
      }
    }
    const { valor, errores } = validarSolicitud(entrada, await this.catalogosActivos());
    if (!valor) throw new BadRequestException({ message: errores.join('. '), errores });
    const dup = await this.existeDuplicado(valor, id);
    if (dup) throw new BadRequestException(`Ya existe la solicitud #${dup.consecutivo} para esta cédula, tipo de examen y fecha`);

    const antes = this.resumen({
      ...actual, ciudadId: actual.ciudadId,
      examenIds: actual.examenes.filter((e) => e.activo).map((e) => e.examenId),
    } as SolicitudValida);
    const despues = this.resumen(valor);
    const cambios = Object.keys(despues).filter((k) => JSON.stringify(antes[k]) !== JSON.stringify(despues[k]));
    if (!cambios.length) return this.prisma.solicitud.findUniqueOrThrow({ where: { id }, include: INCLUDE_SOLICITUD });

    const citaCambio = cambios.some((k) => ['correo', 'sedeIpsId', 'fechaCita', 'horaCita', 'indicaciones', 'examenIds', 'tipoExamenId'].includes(k));
    await this.prisma.$transaction(async (tx) => {
      await tx.solicitud.update({
        where: { id },
        data: {
          cedula: valor.cedula, nombre: valor.nombre, correo: valor.correo, celular: valor.celular,
          sedeContratoId: valor.sedeContratoId, cargoId: valor.cargoId, tipoExamenId: valor.tipoExamenId,
          sedeIpsId: valor.sedeIpsId, ciudadId: valor.ciudadId, fechaCita: valor.fechaCita, horaCita: valor.horaCita,
          indicaciones: valor.indicaciones,
          ...(citaCambio ? { correoEstado: 'PENDIENTE', correoIntentos: 0, correoError: null } : {}),
        },
      });
      // Exámenes: se desactivan los que salen y se activan/crean los que entran (sin borrar filas).
      const previos = new Map(actual.examenes.map((e) => [e.examenId, e.activo]));
      for (const [examenId, activo] of previos) {
        const debe = valor.examenIds.includes(examenId);
        if (activo !== debe) await tx.solicitudExamen.update({ where: { solicitudId_examenId: { solicitudId: id, examenId } }, data: { activo: debe } });
      }
      const nuevos = valor.examenIds.filter((x) => !previos.has(x));
      if (nuevos.length) await tx.solicitudExamen.createMany({ data: nuevos.map((examenId) => ({ solicitudId: id, examenId })) });
      const det = Object.fromEntries(cambios.map((k) => [k, { antes: antes[k], despues: despues[k] }]));
      await this.audit.registrar({ usuarioId: u.id, accion: 'EDITAR', entidad: 'solicitud', entidadId: id, detalle: det, ip }, tx);
    });
    if (citaCambio) void this.enviarCorreo(id);
    return this.prisma.solicitud.findUniqueOrThrow({ where: { id }, include: INCLUDE_SOLICITUD });
  }

  async eliminar(id: string, motivo: string, u: UsuarioSesion, ip: string) {
    if (!esAdmin(u)) throw new ForbiddenException('Solo un administrador puede eliminar registros');
    const m = (motivo ?? '').trim();
    if (m.length < 5) throw new BadRequestException('Indique el motivo de la eliminación');
    const s = await this.prisma.solicitud.findUnique({ where: { id } });
    if (!s || s.eliminado) throw new NotFoundException('Solicitud no encontrada');
    await this.prisma.$transaction(async (tx) => {
      await tx.solicitud.update({ where: { id }, data: { eliminado: true, eliminadoMotivo: m, eliminadoPorId: u.id, eliminadoEn: new Date() } });
      await tx.alerta.updateMany({
        where: { solicitudId: id, estado: 'ABIERTA', atencionId: null },
        data: { estado: 'RESUELTA', resueltaPorId: u.id, resueltaEn: new Date(), comentario: `Solicitud eliminada: ${m}` },
      });
      await this.audit.registrar({ usuarioId: u.id, accion: 'ELIMINAR', entidad: 'solicitud', entidadId: id, detalle: { motivo: m, cedula: s.cedula, nombre: s.nombre }, ip }, tx);
    });
    return { ok: true };
  }

  async restaurar(id: string, u: UsuarioSesion, ip: string) {
    const s = await this.prisma.solicitud.findUnique({ where: { id } });
    if (!s || !s.eliminado) throw new NotFoundException('Solicitud no encontrada');
    await this.prisma.solicitud.update({ where: { id }, data: { eliminado: false, eliminadoMotivo: null, eliminadoPorId: null, eliminadoEn: null } });
    await this.audit.registrar({ usuarioId: u.id, accion: 'RESTAURAR', entidad: 'solicitud', entidadId: id, ip });
    return { ok: true };
  }

  /** Segundo paso del admin: resultado del examen y contratación. */
  async registrarResultado(
    id: string,
    b: { aptitud?: string | null; contratado?: boolean | null; fechaIngreso?: string | null; observaciones?: string | null },
    u: UsuarioSesion, ip: string,
  ) {
    const s = await this.prisma.solicitud.findUnique({ where: { id } });
    if (!s || s.eliminado) throw new NotFoundException('Solicitud no encontrada');
    if (!['CONCILIADO', 'VERIFICADO'].includes(s.estadoCruce)) {
      throw new BadRequestException('Primero debe cruzarse con el informe de la IPS y quedar conciliada o verificada');
    }
    const aptitud = b.aptitud ? (b.aptitud as Aptitud) : null;
    if (aptitud && !(aptitud in Aptitud)) throw new BadRequestException('Resultado inválido');
    const contratado = b.contratado ?? null;
    if (contratado && aptitud === 'NO_APTO') throw new BadRequestException('Una persona no apta no puede quedar como contratada');
    let fechaIngreso: Date | null = null;
    if (contratado) {
      fechaIngreso = parsearFecha(b.fechaIngreso);
      if (!fechaIngreso) throw new BadRequestException('Indique la fecha de ingreso');
    }
    const data = { aptitud, contratado, fechaIngreso, resultadoObs: b.observaciones?.trim() || null, resultadoPorId: u.id, resultadoEn: new Date() };
    await this.prisma.solicitud.update({ where: { id }, data });
    await this.audit.registrar({
      usuarioId: u.id, accion: 'RESULTADO', entidad: 'solicitud', entidadId: id,
      detalle: { antes: { aptitud: s.aptitud, contratado: s.contratado, fechaIngreso: fechaISO(s.fechaIngreso) }, despues: { aptitud, contratado, fechaIngreso: fechaISO(fechaIngreso) } }, ip,
    });
    return this.prisma.solicitud.findUniqueOrThrow({ where: { id }, include: INCLUDE_SOLICITUD });
  }

  async reenviarCorreo(id: string, u: UsuarioSesion, ip: string) {
    const s = await this.prisma.solicitud.findUnique({ where: { id } });
    if (!s || s.eliminado || (!esAdmin(u) && s.creadoPorId !== u.id)) throw new NotFoundException('Solicitud no encontrada');
    await this.prisma.solicitud.update({ where: { id }, data: { correoIntentos: 0 } });
    const r = await this.enviarCorreo(id);
    await this.audit.registrar({ usuarioId: u.id, accion: 'REENVIAR_CORREO', entidad: 'solicitud', entidadId: id, detalle: r, ip });
    if (r.omitido) throw new BadRequestException('El envío de correos está desactivado en la configuración');
    if (!r.ok) throw new BadRequestException(`No se pudo enviar el correo: ${r.error}`);
    return { ok: true };
  }

  /** Envía el correo de la cita al trabajador y deja constancia del resultado. Nunca lanza. */
  async enviarCorreo(id: string): Promise<{ ok: boolean; error?: string; omitido?: boolean }> {
    try {
      const s = await this.prisma.solicitud.findUniqueOrThrow({ where: { id }, include: INCLUDE_SOLICITUD });
      const r = await this.correo.enviarCita({
        nombre: s.nombre, correo: s.correo, cedula: s.cedula, tipoExamen: s.tipoExamen.nombre, cargo: s.cargo.nombre,
        sedeIps: s.sedeIps.nombre, direccion: s.sedeIps.direccion, telefonoIps: s.sedeIps.telefono, ciudad: s.ciudad.nombre,
        fechaCita: s.fechaCita, horaCita: s.horaCita, examenes: s.examenes.map((e) => e.examen.nombre), indicaciones: s.indicaciones,
      });
      await this.prisma.solicitud.update({
        where: { id },
        data: r.ok
          ? { correoEstado: 'ENVIADO', correoEnviadoEn: new Date(), correoError: null, correoIntentos: { increment: 1 } }
          : r.omitido
            ? { correoEstado: 'OMITIDO', correoError: 'Correo desactivado en la configuración' }
            : { correoEstado: 'FALLIDO', correoError: r.error?.slice(0, 500), correoIntentos: { increment: 1 } },
      });
      return r;
    } catch (e) {
      this.log.error(`Correo de solicitud ${id}: ${(e as Error).message}`);
      return { ok: false, error: (e as Error).message };
    }
  }

  private resumen(v: SolicitudValida): Record<string, unknown> {
    return {
      cedula: v.cedula, nombre: v.nombre, correo: v.correo, celular: v.celular,
      sedeContratoId: v.sedeContratoId, cargoId: v.cargoId, tipoExamenId: v.tipoExamenId, sedeIpsId: v.sedeIpsId,
      fechaCita: fechaISO(v.fechaCita), horaCita: v.horaCita, indicaciones: v.indicaciones ?? null,
      examenIds: [...v.examenIds].sort(),
    };
  }
}
