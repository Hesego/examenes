import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { EstadoAtencion, EstadoCruce, Prisma } from '@prisma/client';
import * as ExcelJS from 'exceljs';
import { config } from '../config';
import { PrismaService } from '../prisma/prisma.service';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { AlertasService } from '../alertas/alertas.service';
import type { UsuarioSesion } from '../common/types';
import { fechaISO } from '../common/fechas';
import { normalizar } from '../common/texto';
import { leerInformeIps, type FilaIps } from './parser';
import { AlertaPropuesta, claveTarifa, compararAtencion, elegirSolicitud, requiereVerificacion, SolicitudCruce } from './cruce';

type Tx = Prisma.TransactionClient;

const INCLUDE_CRUCE = { tipoExamen: true, ciudad: true, cargo: true, sedeContrato: true, examenes: { where: { activo: true }, include: { examen: true } } } as const;
type SolicitudConRel = Prisma.SolicitudGetPayload<{ include: typeof INCLUDE_CRUCE }>;

const aCruce = (s: SolicitudConRel): SolicitudCruce => ({
  id: s.id, consecutivo: s.consecutivo, cedula: s.cedula, nombre: s.nombre, tipoExamen: s.tipoExamen.nombre,
  ciudad: s.ciudad.nombre, cargo: s.cargo.nombre, centroCosto: s.sedeContrato.codigo,
  sedeContrato: `${s.sedeContrato.codigo} - ${s.sedeContrato.nombre}`,
  examenes: s.examenes.map((e) => e.examen.nombre), fechaCita: s.fechaCita,
});

/** Solicitudes que todavía pueden recibir una atención de la IPS. */
const DISPONIBLES: EstadoCruce[] = ['PENDIENTE', 'NO_REPORTADO'];

const filaDeAtencion = (a: { filaExcel: number; documento: string; comprobante: string; fecha: Date | null; empresa: string; centroCosto: string | null; ciudad: string; nombre: string; ocupacion: string | null; tipoExamen: string; examenes: Prisma.JsonValue; total: number }): FilaIps => ({
  fila: a.filaExcel, documento: a.documento, comprobante: a.comprobante, fecha: a.fecha, empresa: a.empresa, centroCosto: a.centroCosto,
  ciudad: a.ciudad, nombre: a.nombre, ocupacion: a.ocupacion ?? '', tipoExamen: a.tipoExamen,
  examenes: (a.examenes ?? {}) as Record<string, number>, total: a.total,
});

@Injectable()
export class IpsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditoriaService,
    private readonly alertas: AlertasService,
  ) {}

  private async tarifas(tx: Tx) {
    const ts = await tx.tarifa.findMany({ where: { activo: true }, include: { examen: true, ciudad: true } });
    return new Map(ts.map((t) => [claveTarifa(t.examen.nombre, t.ciudad.nombre), t.valor]));
  }

  /** Importa el informe de atenciones de la IPS y cruza cada fila con las solicitudes de Hesego. */
  async importar(archivo: Express.Multer.File | undefined, u: UsuarioSesion, ip: string) {
    if (!archivo) throw new BadRequestException('Adjunte el informe de la IPS');
    if (!/\.xlsx$/i.test(archivo.originalname)) throw new BadRequestException('El archivo debe ser .xlsx');
    const wb = new ExcelJS.Workbook();
    try {
      await wb.xlsx.load(archivo.buffer as unknown as ArrayBuffer);
    } catch {
      throw new BadRequestException('No se pudo leer el archivo de la IPS');
    }
    const ws = wb.worksheets.find((w) => normalizar(w.name) === 'CONSOLIDADO') ?? wb.worksheets[0];
    if (!ws) throw new BadRequestException('El archivo no tiene hojas');
    const { filas, examenes, errores } = leerInformeIps(ws);
    if (errores.length) throw new BadRequestException(errores.join('. '));
    if (!filas.length) throw new BadRequestException('El informe de la IPS no tiene atenciones');

    const yaImportado = await this.prisma.informeIps.findFirst({ where: { archivoNombre: archivo.originalname }, select: { createdAt: true } });

    const fechas = filas.map((f) => f.fecha).filter((f): f is Date => !!f).sort((a, b) => a.getTime() - b.getTime());
    const { informeId, alertaIds, resumen } = await this.prisma.$transaction(async (tx) => {
      // Los exámenes nuevos que trae la IPS se agregan al catálogo para poder solicitarlos y tarifarlos.
      const existentes = new Set((await tx.examen.findMany({ select: { nombre: true } })).map((e) => normalizar(e.nombre)));
      const nuevos = examenes.filter((e) => !existentes.has(normalizar(e)));
      if (nuevos.length) await tx.examen.createMany({ data: nuevos.map((nombre) => ({ nombre })), skipDuplicates: true });

      const informe = await tx.informeIps.create({
        data: {
          archivoNombre: archivo.originalname.slice(0, 250), importadoPorId: u.id,
          fechaDesde: fechas[0] ?? null, fechaHasta: fechas[fechas.length - 1] ?? null,
          totalFilas: filas.length, totalValor: filas.reduce((t, f) => t + f.total, 0), resumen: {},
        },
      });
      const tarifas = await this.tarifas(tx);
      const alertaIds: string[] = [];
      const conteo: Record<string, number> = {};
      const vistos = new Map<string, string>();
      for (const f of filas) {
        const r = await this.cruzarFila(tx, informe.id, f, tarifas, vistos);
        conteo[r.estado] = (conteo[r.estado] ?? 0) + 1;
        alertaIds.push(...r.alertaIds);
      }
      const resumen = {
        porEstado: conteo, alertas: alertaIds.length, examenesNuevos: nuevos,
        advertencia: yaImportado ? `Ya se había importado un archivo con el mismo nombre el ${fechaISO(yaImportado.createdAt)}` : null,
      };
      await tx.informeIps.update({ where: { id: informe.id }, data: { resumen } });
      await this.audit.registrar({ usuarioId: u.id, accion: 'IMPORTAR_IPS', entidad: 'informe_ips', entidadId: informe.id, detalle: { archivo: archivo.originalname, filas: filas.length, ...resumen }, ip }, tx);
      return { informeId: informe.id, alertaIds, resumen };
    }, { timeout: 120_000 });

    void this.alertas.notificar(alertaIds, `La importación del informe de la IPS "${archivo.originalname}"`);
    return { informeId, filas: filas.length, ...resumen };
  }

  /** Cruza una fila del informe. `vistos` detecta comprobantes repetidos dentro del mismo archivo. */
  private async cruzarFila(tx: Tx, informeId: string, f: FilaIps, tarifas: Map<string, number>, vistos: Map<string, string>) {
    const base = {
      informeId, filaExcel: f.fila, documento: f.documento, comprobante: f.comprobante, fecha: f.fecha, empresa: f.empresa,
      centroCosto: f.centroCosto, ciudad: f.ciudad, nombre: f.nombre, ocupacion: f.ocupacion || null, tipoExamen: f.tipoExamen,
      examenes: f.examenes, total: f.total,
    };
    const alertaIds: string[] = [];
    const crearAlertas = async (props: AlertaPropuesta[], atencionId: string, solicitudId: string | null) => {
      for (const p of props) {
        const a = await tx.alerta.create({ data: { ...p, detalle: p.detalle as Prisma.InputJsonValue, atencionId, solicitudId } });
        alertaIds.push(a.id);
      }
    };

    // 1. Doble cobro: el comprobante ya llegó en este u otro informe
    const previo = f.comprobante
      ? vistos.get(f.comprobante) ?? (await tx.atencionIps.findFirst({ where: { comprobante: f.comprobante, informeId: { not: informeId } }, select: { id: true } }))?.id
      : undefined;
    if (previo) {
      const at = await tx.atencionIps.create({ data: { ...base, estado: 'DUPLICADO', duplicadaDeId: previo } });
      await crearAlertas([{
        tipo: 'DOBLE_COBRO', severidad: 'ALTA',
        mensaje: `El comprobante ${f.comprobante} de ${f.nombre} (CC ${f.documento}) ya fue reportado antes por la IPS`,
        detalle: { comprobante: f.comprobante, valor: f.total },
      }], at.id, null);
      return { estado: 'DUPLICADO' as EstadoAtencion, alertaIds };
    }

    // 2. Buscar la solicitud de Hesego
    const disponibles = await tx.solicitud.findMany({ where: { cedula: f.documento, eliminado: false, estadoCruce: { in: DISPONIBLES } }, include: INCLUDE_CRUCE });
    const elegida = elegirSolicitud(f, disponibles.map(aCruce), config.cruce.ventanaDias);

    if (!elegida) {
      const yaCruzadas = await tx.solicitud.count({ where: { cedula: f.documento, eliminado: false, estadoCruce: { notIn: DISPONIBLES } } });
      const at = await tx.atencionIps.create({ data: { ...base, estado: 'NO_REGISTRADO' } });
      if (f.comprobante) vistos.set(f.comprobante, at.id);
      await crearAlertas([yaCruzadas
        ? {
            tipo: 'DOBLE_COBRO', severidad: 'ALTA',
            mensaje: `La IPS reporta otra atención de ${f.nombre} (CC ${f.documento}), pero todas sus solicitudes ya fueron cruzadas`,
            detalle: { comprobante: f.comprobante, valor: f.total, tipoExamen: f.tipoExamen },
          }
        : {
            tipo: 'NO_REGISTRADO', severidad: 'ALTA',
            mensaje: `La IPS atendió a ${f.nombre} (CC ${f.documento}, ${f.tipoExamen}, ${fechaISO(f.fecha)}) y Hesego no tiene una solicitud registrada`,
            detalle: { comprobante: f.comprobante, valor: f.total, empresa: f.empresa },
          }], at.id, null);
      return { estado: 'NO_REGISTRADO' as EstadoAtencion, alertaIds };
    }

    const props = compararAtencion(f, elegida, { ventanaDias: config.cruce.ventanaDias, tarifas });
    const estado: EstadoAtencion = requiereVerificacion(props) ? 'CON_DIFERENCIAS' : 'CONCILIADO';
    const at = await tx.atencionIps.create({ data: { ...base, estado, solicitudId: elegida.id } });
    if (f.comprobante) vistos.set(f.comprobante, at.id);
    await tx.solicitud.update({ where: { id: elegida.id }, data: { estadoCruce: estado, cruzadaEn: new Date() } });
    await this.cerrarNoReportado(tx, elegida.id, informeId);
    await crearAlertas(props, at.id, elegida.id);
    return { estado, alertaIds };
  }

  /** Al aparecer en un informe, se cierran las alertas de "no reportado" de la solicitud. */
  private async cerrarNoReportado(tx: Tx, solicitudId: string, informeId: string) {
    await tx.alerta.updateMany({
      where: { solicitudId, tipo: 'NO_REPORTADO', estado: 'ABIERTA' },
      data: { estado: 'RESUELTA', resueltaEn: new Date(), comentario: `La IPS la reportó en el informe ${informeId}` },
    });
  }

  listarInformes() {
    return this.prisma.informeIps.findMany({
      include: { importadoPor: { select: { nombre: true } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  async obtenerInforme(id: string) {
    const inf = await this.prisma.informeIps.findUnique({
      where: { id },
      include: {
        importadoPor: { select: { nombre: true } },
        atenciones: {
          orderBy: { filaExcel: 'asc' },
          include: {
            solicitud: { select: { id: true, consecutivo: true, nombre: true, cedula: true, creadoPor: { select: { nombre: true } } } },
            alertas: { orderBy: { severidad: 'asc' } },
          },
        },
      },
    });
    if (!inf) throw new NotFoundException('Informe no encontrado');
    return inf;
  }

  /** Detalle para la pantalla de verificación lado a lado. */
  async obtenerAtencion(id: string) {
    const a = await this.prisma.atencionIps.findUnique({
      where: { id },
      include: {
        informe: { select: { id: true, archivoNombre: true } },
        alertas: { orderBy: [{ estado: 'asc' }, { severidad: 'asc' }] },
        solicitud: {
          include: {
            sedeContrato: true, cargo: true, tipoExamen: true, ciudad: true, sedeIps: true,
            examenes: { where: { activo: true }, include: { examen: true } },
            creadoPor: { select: { nombre: true, email: true } },
          },
        },
      },
    });
    if (!a) throw new NotFoundException('Atención no encontrada');
    // Candidatas para vincular manualmente (misma cédula o nombre parecido, aún sin cruzar)
    const candidatas = a.solicitudId
      ? []
      : await this.prisma.solicitud.findMany({
          where: {
            eliminado: false, estadoCruce: { in: DISPONIBLES },
            OR: [{ cedula: a.documento }, ...a.nombre.split(' ').filter((t) => t.length > 3).slice(0, 4).map((t) => ({ nombre: { contains: t, mode: 'insensitive' as const } }))],
          },
          include: { tipoExamen: true, ciudad: true, creadoPor: { select: { nombre: true } } },
          orderBy: { fechaCita: 'desc' },
          take: 20,
        });
    return { ...a, candidatas };
  }

  /** El admin confirma que es la misma persona (o rechaza) y cierra las alertas de la atención. */
  async verificar(id: string, decision: 'CONFIRMAR' | 'RECHAZAR', comentario: string, u: UsuarioSesion, ip: string) {
    const c = (comentario ?? '').trim();
    if (c.length < 5) throw new BadRequestException('Escriba un comentario que explique la decisión');
    const a = await this.prisma.atencionIps.findUnique({ where: { id } });
    if (!a) throw new NotFoundException('Atención no encontrada');
    if (!['CON_DIFERENCIAS', 'CONCILIADO', 'NO_REGISTRADO', 'DUPLICADO'].includes(a.estado)) throw new BadRequestException('Esta atención ya fue verificada');
    if (decision === 'CONFIRMAR' && !a.solicitudId) throw new BadRequestException('Vincule primero la atención a una solicitud');
    const estado: EstadoAtencion = decision === 'CONFIRMAR' ? 'VERIFICADO' : 'RECHAZADO';
    await this.prisma.$transaction(async (tx) => {
      await tx.atencionIps.update({ where: { id }, data: { estado, verificadaPorId: u.id, verificadaEn: new Date(), verificacionObs: c } });
      if (a.solicitudId) {
        await tx.solicitud.update({
          where: { id: a.solicitudId },
          // Si se rechaza, la solicitud vuelve a quedar disponible para un próximo cruce
          data: decision === 'CONFIRMAR' ? { estadoCruce: 'VERIFICADO' } : { estadoCruce: 'PENDIENTE', cruzadaEn: null },
        });
        if (decision === 'RECHAZAR') await tx.atencionIps.update({ where: { id }, data: { solicitudId: null } });
      }
      await tx.alerta.updateMany({
        where: { atencionId: id, estado: 'ABIERTA' },
        data: { estado: 'RESUELTA', resueltaPorId: u.id, resueltaEn: new Date(), comentario: `${decision === 'CONFIRMAR' ? 'Verificada' : 'Rechazada'}: ${c}` },
      });
      await this.audit.registrar({ usuarioId: u.id, accion: decision === 'CONFIRMAR' ? 'VERIFICAR_ATENCION' : 'RECHAZAR_ATENCION', entidad: 'atencion_ips', entidadId: id, detalle: { solicitudId: a.solicitudId, comentario: c }, ip }, tx);
    });
    return this.obtenerAtencion(id);
  }

  /** Vincula manualmente una atención sin solicitud (p. ej. cédula mal digitada) y recalcula las alertas. */
  async vincular(id: string, solicitudId: string, u: UsuarioSesion, ip: string) {
    const a = await this.prisma.atencionIps.findUnique({ where: { id } });
    if (!a) throw new NotFoundException('Atención no encontrada');
    if (a.solicitudId || !['NO_REGISTRADO'].includes(a.estado)) throw new BadRequestException('Solo se pueden vincular atenciones sin solicitud');
    const s = await this.prisma.solicitud.findUnique({ where: { id: solicitudId }, include: INCLUDE_CRUCE });
    if (!s || s.eliminado || !DISPONIBLES.includes(s.estadoCruce)) throw new BadRequestException('La solicitud no está disponible para cruzar');

    const alertaIds = await this.prisma.$transaction(async (tx) => {
      const props = compararAtencion(filaDeAtencion(a), aCruce(s), { ventanaDias: config.cruce.ventanaDias, tarifas: await this.tarifas(tx) });
      if (s.cedula !== a.documento) {
        props.unshift({
          tipo: 'NOMBRE_DIFERENTE', severidad: 'ALTA',
          mensaje: `Vinculada manualmente: la cédula registrada por Hesego (${s.cedula}) es distinta a la de la IPS (${a.documento})`,
          detalle: { hesego: s.cedula, ips: a.documento, manual: true },
        });
      }
      // Con vínculo manual siempre se exige verificación
      await tx.atencionIps.update({ where: { id }, data: { solicitudId, estado: 'CON_DIFERENCIAS' } });
      await tx.solicitud.update({ where: { id: solicitudId }, data: { estadoCruce: 'CON_DIFERENCIAS', cruzadaEn: new Date() } });
      await tx.alerta.updateMany({
        where: { atencionId: id, estado: 'ABIERTA', tipo: 'NO_REGISTRADO' },
        data: { estado: 'RESUELTA', resueltaPorId: u.id, resueltaEn: new Date(), comentario: `Vinculada manualmente a la solicitud #${s.consecutivo}` },
      });
      await this.cerrarNoReportado(tx, solicitudId, a.informeId);
      const ids: string[] = [];
      for (const p of props) {
        const al = await tx.alerta.create({ data: { ...p, detalle: p.detalle as Prisma.InputJsonValue, atencionId: id, solicitudId } });
        ids.push(al.id);
      }
      await this.audit.registrar({ usuarioId: u.id, accion: 'VINCULAR_ATENCION', entidad: 'atencion_ips', entidadId: id, detalle: { solicitudId, consecutivo: s.consecutivo }, ip }, tx);
      return ids;
    });
    void this.alertas.notificar(alertaIds, 'La vinculación manual de una atención de la IPS');
    return this.obtenerAtencion(id);
  }

  /**
   * Borra definitivamente un informe (p. ej. uno de prueba) con sus atenciones y alertas. Solo el super administrador.
   * Las solicitudes que quedan sin ninguna atención de la IPS vuelven a PENDIENTE para cruzarse con otro informe.
   */
  async eliminarInforme(id: string, motivo: string, u: UsuarioSesion, ip: string) {
    const m = (motivo ?? '').trim();
    if (m.length < 5) throw new BadRequestException('Indique el motivo de la eliminación');
    const inf = await this.prisma.informeIps.findUnique({ where: { id } });
    if (!inf) throw new NotFoundException('Informe no encontrado');
    return this.prisma.$transaction(async (tx) => {
      const atenciones = await tx.atencionIps.findMany({ where: { informeId: id }, select: { id: true, solicitudId: true } });
      const atencionIds = atenciones.map((a) => a.id);
      const solicitudIds = [...new Set(atenciones.map((a) => a.solicitudId).filter((s): s is string => !!s))];
      const alertas = await tx.alerta.deleteMany({ where: { atencionId: { in: atencionIds } } });
      await tx.atencionIps.deleteMany({ where: { informeId: id } });
      // Solo se reabren las que no tienen atenciones en otros informes
      const conOtras = new Set((await tx.atencionIps.findMany({ where: { solicitudId: { in: solicitudIds } }, select: { solicitudId: true } })).map((a) => a.solicitudId));
      const reabrir = solicitudIds.filter((s) => !conOtras.has(s));
      if (reabrir.length) await tx.solicitud.updateMany({ where: { id: { in: reabrir } }, data: { estadoCruce: 'PENDIENTE', cruzadaEn: null } });
      await tx.informeIps.delete({ where: { id } });
      const detalle = {
        motivo: m, archivo: inf.archivoNombre, importadoEn: inf.createdAt.toISOString(), atenciones: atencionIds.length,
        valor: inf.totalValor, alertasBorradas: alertas.count, solicitudesReabiertas: reabrir.length,
      };
      await this.audit.registrar({ usuarioId: u.id, accion: 'ELIMINAR_INFORME_IPS', entidad: 'informe_ips', entidadId: id, detalle, ip }, tx);
      return detalle;
    }, { timeout: 120_000 });
  }

  /** Vuelve a cruzar las atenciones sin solicitud de un informe (por si Hesego las registró después). */
  async recruzar(informeId: string, u: UsuarioSesion, ip: string) {
    const pendientes = await this.prisma.atencionIps.findMany({ where: { informeId, estado: 'NO_REGISTRADO', solicitudId: null } });
    if (!pendientes.length) return { cruzadas: 0 };
    let cruzadas = 0;
    const alertaIds: string[] = [];
    await this.prisma.$transaction(async (tx) => {
      const tarifas = await this.tarifas(tx);
      for (const a of pendientes) {
        const disponibles = await tx.solicitud.findMany({ where: { cedula: a.documento, eliminado: false, estadoCruce: { in: DISPONIBLES } }, include: INCLUDE_CRUCE });
        const f = filaDeAtencion(a);
        const elegida = elegirSolicitud(f, disponibles.map(aCruce), config.cruce.ventanaDias);
        if (!elegida) continue;
        const props = compararAtencion(f, elegida, { ventanaDias: config.cruce.ventanaDias, tarifas });
        const estado: EstadoAtencion = requiereVerificacion(props) ? 'CON_DIFERENCIAS' : 'CONCILIADO';
        await tx.atencionIps.update({ where: { id: a.id }, data: { solicitudId: elegida.id, estado } });
        await tx.solicitud.update({ where: { id: elegida.id }, data: { estadoCruce: estado, cruzadaEn: new Date() } });
        await tx.alerta.updateMany({
          where: { atencionId: a.id, estado: 'ABIERTA', tipo: 'NO_REGISTRADO' },
          data: { estado: 'RESUELTA', resueltaPorId: u.id, resueltaEn: new Date(), comentario: `Cruzada con la solicitud #${elegida.consecutivo} al volver a cruzar` },
        });
        await this.cerrarNoReportado(tx, elegida.id, informeId);
        for (const p of props) {
          const al = await tx.alerta.create({ data: { ...p, detalle: p.detalle as Prisma.InputJsonValue, atencionId: a.id, solicitudId: elegida.id } });
          alertaIds.push(al.id);
        }
        cruzadas++;
      }
      await this.audit.registrar({ usuarioId: u.id, accion: 'RECRUZAR_IPS', entidad: 'informe_ips', entidadId: informeId, detalle: { revisadas: pendientes.length, cruzadas }, ip }, tx);
    }, { timeout: 120_000 });
    void this.alertas.notificar(alertaIds, 'Un nuevo cruce del informe de la IPS');
    return { cruzadas, revisadas: pendientes.length };
  }
}
