import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import * as ExcelJS from 'exceljs';
import { PrismaService } from '../prisma/prisma.service';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { SolicitudesService } from '../solicitudes/solicitudes.service';
import { normalizar } from '../common/texto';
import { marcado, texto, valorCelda } from '../common/excel';
import { fechaISO } from '../common/fechas';
import type { UsuarioSesion } from '../common/types';
import { EntradaSolicitud, validarSolicitud } from '../solicitudes/validacion';

const HOJA = 'PLANTILLA EXAMENES MEDICOS';
const HOJA_LISTAS = 'LISTAS';
const MARCA = 'PLANTILLA_RRHH_HESEGO_V1';
const FILA_ENCABEZADO = 2;
const PRIMERA_FILA = 3;
const FILAS_CON_LISTAS = 500;

/** Columnas fijas de la plantilla (las de exámenes se agregan según el catálogo vigente). */
const COLUMNAS = [
  { clave: 'cedula', titulo: 'CÉDULA', ancho: 16 },
  { clave: 'nombre', titulo: 'NOMBRE COMPLETO', ancho: 38 },
  { clave: 'correo', titulo: 'CORREO DEL TRABAJADOR', ancho: 32 },
  { clave: 'celular', titulo: 'CELULAR (WHATSAPP)', ancho: 18 },
  { clave: 'sedeContrato', titulo: 'SEDE-CONTRATO', ancho: 46 },
  { clave: 'cargo', titulo: 'CARGO', ancho: 38 },
  { clave: 'tipoExamen', titulo: 'TIPO DE EXAMEN', ancho: 22 },
  { clave: 'sedeIps', titulo: 'SEDE IPS (LUGAR DE LA CITA)', ancho: 42 },
  { clave: 'fechaCita', titulo: 'FECHA CITA (DD/MM/AAAA)', ancho: 18 },
  { clave: 'horaCita', titulo: 'HORA CITA (HH:MM 24H)', ancho: 16 },
  { clave: 'indicaciones', titulo: 'INDICACIONES PARA EL TRABAJADOR', ancho: 40 },
] as const;
type ClaveFija = (typeof COLUMNAS)[number]['clave'];

const COLOR = { navy: 'FF0E4A57', tealProfundo: 'FF0A7D8C', papel: 'FFF1F5F7', linea: 'FFE2EAED', naranja: 'FFFF6B1A', blanco: 'FFFFFFFF', tinta: 'FF14313B' };

export const etiquetaSedeContrato = (s: { codigo: string; nombre: string }) => `${s.codigo} - ${s.nombre}`;
export const etiquetaSedeIps = (s: { nombre: string; ciudad: { nombre: string } }) => `${s.nombre} · ${s.ciudad.nombre}`;

export interface FilaPrevia {
  fila: number;
  datos: Record<string, string>;
  examenes: string[];
  errores: string[];
  entrada?: SerializadaEntrada;
}
type SerializadaEntrada = Omit<EntradaSolicitud, 'fechaCita'> & { fechaCita: string | null };

@Injectable()
export class PlantillaService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditoriaService,
    private readonly solicitudes: SolicitudesService,
  ) {}

  private async catalogos() {
    const [sedesContrato, cargos, tiposExamen, examenes, sedesIps] = await Promise.all([
      this.prisma.sedeContrato.findMany({ where: { activo: true }, orderBy: { codigo: 'asc' } }),
      this.prisma.cargo.findMany({ where: { activo: true }, orderBy: { nombre: 'asc' } }),
      this.prisma.tipoExamen.findMany({ where: { activo: true }, orderBy: { nombre: 'asc' } }),
      this.prisma.examen.findMany({ where: { activo: true }, orderBy: { nombre: 'asc' } }),
      this.prisma.sedeIps.findMany({ where: { activo: true, ciudad: { activo: true } }, include: { ciudad: true }, orderBy: { nombre: 'asc' } }),
    ]);
    return { sedesContrato, cargos, tiposExamen, examenes, sedesIps };
  }

  /** Genera la plantilla vacía con las listas desplegables del catálogo vigente. */
  async generar(): Promise<Buffer> {
    const cat = await this.catalogos();
    const wb = new ExcelJS.Workbook();
    wb.creator = 'Hesego Ingeniería · App de exámenes médicos';
    wb.created = new Date();

    const ws = wb.addWorksheet(HOJA, { views: [{ state: 'frozen', xSplit: 2, ySplit: FILA_ENCABEZADO }] });
    const instr = wb.addWorksheet('INSTRUCCIONES');
    const listas = wb.addWorksheet(HOJA_LISTAS, { state: 'veryHidden' });

    // --- Hoja de listas (oculta)
    const columnasListas: [string, string[]][] = [
      ['SEDE-CONTRATO', cat.sedesContrato.map(etiquetaSedeContrato)],
      ['CARGO', cat.cargos.map((c) => c.nombre)],
      ['TIPO DE EXAMEN', cat.tiposExamen.map((c) => c.nombre)],
      ['SEDE IPS', cat.sedesIps.map(etiquetaSedeIps)],
      ['MARCA', ['X']],
    ];
    const rangos: Record<string, string | null> = {};
    columnasListas.forEach(([titulo, valores], i) => {
      const col = i + 1;
      listas.getCell(1, col).value = titulo;
      valores.forEach((v, j) => (listas.getCell(j + 2, col).value = v));
      const letra = listas.getColumn(col).letter;
      rangos[titulo] = valores.length ? `'${HOJA_LISTAS}'!$${letra}$2:$${letra}$${valores.length + 1}` : null;
    });
    listas.getCell(1, 10).value = MARCA;

    // --- Hoja principal
    const totalCols = COLUMNAS.length + cat.examenes.length;
    ws.mergeCells(1, 1, 1, Math.max(totalCols, 2));
    const t = ws.getCell(1, 1);
    t.value = 'RELACIÓN DE EXÁMENES MÉDICOS · HESEGO INGENIERÍA S.A.S.';
    t.font = { name: 'Arial Black', size: 14, color: { argb: COLOR.blanco } };
    t.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR.navy } };
    t.alignment = { vertical: 'middle', indent: 1 };
    ws.getRow(1).height = 30;

    const encabezados = [...COLUMNAS.map((c) => c.titulo), ...cat.examenes.map((e) => e.nombre)];
    const filaEnc = ws.getRow(FILA_ENCABEZADO);
    encabezados.forEach((h, i) => {
      const c = filaEnc.getCell(i + 1);
      c.value = h;
      const esExamen = i >= COLUMNAS.length;
      c.font = { name: 'Arial', bold: true, size: 10, color: { argb: COLOR.blanco } };
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: esExamen ? COLOR.tealProfundo : COLOR.tinta } };
      c.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
      c.border = { bottom: { style: 'medium', color: { argb: COLOR.naranja } } };
      ws.getColumn(i + 1).width = esExamen ? 16 : COLUMNAS[i].ancho;
    });
    filaEnc.height = 48;

    const ultima = PRIMERA_FILA + FILAS_CON_LISTAS - 1;
    const lista = (col: number, rango: string | null, titulo: string) => {
      if (!rango) return;
      for (let r = PRIMERA_FILA; r <= ultima; r++) {
        ws.getCell(r, col).dataValidation = {
          type: 'list', allowBlank: true, formulae: [rango], showErrorMessage: true,
          errorTitle: titulo, error: 'Seleccione un valor de la lista',
        };
      }
    };
    const idx = (k: ClaveFija) => COLUMNAS.findIndex((c) => c.clave === k) + 1;
    lista(idx('sedeContrato'), rangos['SEDE-CONTRATO'], 'Sede-contrato');
    lista(idx('cargo'), rangos['CARGO'], 'Cargo');
    lista(idx('tipoExamen'), rangos['TIPO DE EXAMEN'], 'Tipo de examen');
    lista(idx('sedeIps'), rangos['SEDE IPS'], 'Sede IPS');
    for (let i = 0; i < cat.examenes.length; i++) lista(COLUMNAS.length + 1 + i, rangos['MARCA'], 'Examen');
    for (let r = PRIMERA_FILA; r <= ultima; r++) {
      ws.getCell(r, idx('cedula')).numFmt = '@';
      ws.getCell(r, idx('celular')).numFmt = '@';
      ws.getCell(r, idx('fechaCita')).numFmt = 'dd/mm/yyyy';
      ws.getCell(r, idx('horaCita')).numFmt = '@';
    }

    // --- Instrucciones
    instr.getColumn(1).width = 110;
    const lineas: [string, boolean?][] = [
      ['CÓMO DILIGENCIAR LA PLANTILLA', true],
      ['1. Diligencie una fila por cada persona enviada a exámenes, desde la fila 3 de la hoja "PLANTILLA EXAMENES MEDICOS".'],
      ['2. Cédula y celular solo con números. El celular debe tener 10 dígitos y empezar por 3.'],
      ['3. El correo del trabajador es obligatorio: allí le llegan los datos de su cita.'],
      ['4. Sede-contrato, cargo, tipo de examen y sede IPS se eligen de la lista desplegable. Si falta una opción, pídale al administrador que la cree en la plataforma y descargue de nuevo la plantilla.'],
      ['5. Fecha de la cita en formato DD/MM/AAAA y hora en formato 24 horas (por ejemplo 07:30 o 14:00).'],
      ['6. Marque con X cada examen que debe realizarse la persona.'],
      ['7. No cambie los títulos de las columnas ni el nombre de las hojas.'],
      ['8. Al subirla, la plataforma muestra una vista previa con los errores por fila antes de cargar los registros.'],
      [''],
      [`Plantilla generada el ${new Date().toLocaleString('es-CO', { timeZone: 'America/Bogota' })}. Las listas corresponden a los catálogos vigentes en ese momento.`],
    ];
    lineas.forEach(([txt, titulo], i) => {
      const c = instr.getCell(i + 1, 1);
      c.value = txt;
      c.font = titulo ? { name: 'Arial Black', size: 13, color: { argb: COLOR.tinta } } : { name: 'Arial', size: 11, color: { argb: COLOR.tinta } };
      c.alignment = { wrapText: true, vertical: 'top' };
    });

    return Buffer.from(await wb.xlsx.writeBuffer());
  }

  /** Lee la plantilla diligenciada y guarda una vista previa en borrador. */
  async previsualizar(archivo: Express.Multer.File | undefined, u: UsuarioSesion, ip: string) {
    if (!archivo) throw new BadRequestException('Adjunte la plantilla diligenciada');
    if (!/\.xlsx$/i.test(archivo.originalname)) throw new BadRequestException('El archivo debe ser .xlsx');
    const wb = new ExcelJS.Workbook();
    try {
      await wb.xlsx.load(archivo.buffer as unknown as ArrayBuffer);
    } catch {
      throw new BadRequestException('No se pudo leer el archivo. Verifique que sea la plantilla en formato .xlsx');
    }
    const ws = wb.getWorksheet(HOJA) ?? wb.worksheets.find((w) => normalizar(w.name).startsWith('PLANTILLA'));
    if (!ws) throw new BadRequestException(`El archivo no tiene la hoja "${HOJA}". Descargue la plantilla desde la plataforma.`);

    // Mapa de columnas por título
    const enc = ws.getRow(FILA_ENCABEZADO);
    const porTitulo = new Map<string, number>();
    enc.eachCell((c, col) => {
      const t = normalizar(texto(c));
      if (t) porTitulo.set(t, col);
    });
    const colDe: Partial<Record<ClaveFija, number>> = {};
    const faltantes: string[] = [];
    for (const c of COLUMNAS) {
      const col = porTitulo.get(normalizar(c.titulo));
      if (col) colDe[c.clave] = col;
      else faltantes.push(c.titulo);
    }
    if (faltantes.length) {
      throw new BadRequestException(`La plantilla no tiene las columnas: ${faltantes.join(', ')}. Descargue la versión vigente desde la plataforma.`);
    }

    const cat = await this.catalogos();
    const mapaSedes = new Map<string, string>();
    for (const s of cat.sedesContrato) {
      mapaSedes.set(normalizar(etiquetaSedeContrato(s)), s.id);
      mapaSedes.set(normalizar(s.codigo), s.id);
    }
    const mapaNombre = (xs: { id: string; nombre: string }[]) => new Map(xs.map((x) => [normalizar(x.nombre), x.id]));
    const mapaCargos = mapaNombre(cat.cargos);
    const mapaTipos = mapaNombre(cat.tiposExamen);
    const mapaIps = new Map(cat.sedesIps.map((s) => [normalizar(etiquetaSedeIps(s)), s.id]));
    const columnasExamen: { col: number; examen: { id: string; nombre: string } | null; titulo: string }[] = [];
    const fijas = new Set(Object.values(colDe));
    const examenesPorNombre = new Map(cat.examenes.map((e) => [normalizar(e.nombre), e]));
    for (const [t, col] of porTitulo) {
      if (fijas.has(col)) continue;
      columnasExamen.push({ col, examen: examenesPorNombre.get(t) ?? null, titulo: texto(enc.getCell(col)) });
    }

    const activos = await this.solicitudes.catalogosActivos();
    const filas: FilaPrevia[] = [];
    const ultimaFila = ws.actualRowCount + FILA_ENCABEZADO + 50;
    for (let r = PRIMERA_FILA; r <= Math.max(ultimaFila, ws.rowCount); r++) {
      const row = ws.getRow(r);
      const g = (k: ClaveFija) => row.getCell(colDe[k]!);
      const algunDato = [...Object.values(colDe), ...columnasExamen.map((c) => c.col)].some((c) => {
        const v = valorCelda(row.getCell(c));
        return v !== null && v !== '';
      });
      if (!algunDato) continue;

      const errores: string[] = [];
      const buscar = (mapa: Map<string, string>, valor: string, etiqueta: string) => {
        if (!valor) return null;
        const id = mapa.get(normalizar(valor));
        if (!id) errores.push(`${etiqueta} "${valor}" no existe en el catálogo`);
        return id ?? null;
      };
      const sedeTxt = texto(g('sedeContrato'));
      const sedeId = buscar(mapaSedes, sedeTxt, 'Sede-contrato') ?? buscar(mapaSedes, sedeTxt.split(' - ')[0] ?? '', 'Código');
      const examenIds: string[] = [];
      const examenNombres: string[] = [];
      for (const c of columnasExamen) {
        if (!marcado(row.getCell(c.col))) continue;
        if (!c.examen) errores.push(`El examen "${c.titulo}" no existe o está inactivo`);
        else { examenIds.push(c.examen.id); examenNombres.push(c.examen.nombre); }
      }
      const fechaRaw = valorCelda(g('fechaCita'));
      const horaRaw = valorCelda(g('horaCita'));
      const entrada: EntradaSolicitud = {
        cedula: valorCelda(g('cedula')), nombre: texto(g('nombre')), correo: texto(g('correo')), celular: valorCelda(g('celular')),
        sedeContratoId: sedeId,
        cargoId: buscar(mapaCargos, texto(g('cargo')), 'Cargo'),
        tipoExamenId: buscar(mapaTipos, texto(g('tipoExamen')), 'Tipo de examen'),
        sedeIpsId: buscar(mapaIps, texto(g('sedeIps')), 'Sede IPS'),
        fechaCita: fechaRaw, horaCita: horaRaw, indicaciones: texto(g('indicaciones')), examenIds,
      };
      const v = validarSolicitud(entrada, activos);
      // Evita repetir el mensaje genérico cuando ya se explicó por qué no se encontró el valor
      for (const e of v.errores) {
        if (!errores.some((x) => x.split(' ')[0] === e.split(' ')[0])) errores.push(e);
      }
      if (v.valor) {
        const dup = await this.solicitudes.existeDuplicado(v.valor);
        if (dup) errores.push(`Ya existe la solicitud #${dup.consecutivo} para esta cédula, tipo de examen y fecha`);
        const repetida = filas.find((f) => f.entrada && f.entrada.cedula === v.valor!.cedula && f.entrada.tipoExamenId === v.valor!.tipoExamenId && f.entrada.fechaCita === fechaISO(v.valor!.fechaCita));
        if (repetida) errores.push(`Repetida con la fila ${repetida.fila} del mismo archivo`);
      }
      filas.push({
        fila: r,
        datos: {
          cedula: texto(g('cedula')), nombre: texto(g('nombre')), correo: texto(g('correo')), celular: texto(g('celular')),
          sedeContrato: sedeTxt, cargo: texto(g('cargo')), tipoExamen: texto(g('tipoExamen')), sedeIps: texto(g('sedeIps')),
          fechaCita: v.valor ? fechaISO(v.valor.fechaCita) : texto(g('fechaCita')),
          horaCita: v.valor ? v.valor.horaCita : texto(g('horaCita')), indicaciones: texto(g('indicaciones')),
        },
        examenes: examenNombres,
        errores,
        entrada: errores.length || !v.valor ? undefined : { ...entrada, cedula: v.valor.cedula, celular: v.valor.celular, horaCita: v.valor.horaCita, fechaCita: fechaISO(v.valor.fechaCita) },
      });
    }

    if (!filas.length) {
      await this.audit.registrar({ usuarioId: u.id, accion: 'PLANTILLA_VACIA', entidad: 'carga_plantilla', detalle: { archivo: archivo.originalname }, ip });
      throw new BadRequestException({ message: 'La plantilla no tiene registros. El archivo fue omitido.', code: 'PLANTILLA_VACIA' });
    }

    const validas = filas.filter((f) => !f.errores.length).length;
    const carga = await this.prisma.cargaPlantilla.create({
      data: {
        archivoNombre: archivo.originalname.slice(0, 200), usuarioId: u.id, filasTotal: filas.length,
        filasValidas: validas, filasConError: filas.length - validas, filas: filas as unknown as Prisma.InputJsonValue,
      },
    });
    await this.audit.registrar({ usuarioId: u.id, accion: 'PLANTILLA_PREVIA', entidad: 'carga_plantilla', entidadId: carga.id, detalle: { archivo: archivo.originalname, filas: filas.length, validas }, ip });
    return { id: carga.id, archivoNombre: carga.archivoNombre, filasTotal: filas.length, filasValidas: validas, filasConError: filas.length - validas, filas: filas.map(({ entrada: _e, ...f }) => f) };
  }

  /** Confirma la carga: inserta las filas válidas y envía el correo de la cita a cada trabajador. */
  async confirmar(id: string, u: UsuarioSesion, ip: string) {
    const carga = await this.prisma.cargaPlantilla.findUnique({ where: { id } });
    if (!carga || carga.usuarioId !== u.id) throw new NotFoundException('Carga no encontrada');
    if (carga.estado !== 'BORRADOR') throw new BadRequestException('Esta carga ya fue procesada');
    if (Date.now() - carga.createdAt.getTime() > 24 * 3600 * 1000) throw new BadRequestException('La vista previa venció. Suba de nuevo el archivo.');
    const filas = carga.filas as unknown as FilaPrevia[];
    const cat = await this.solicitudes.catalogosActivos();
    const resultado: { fila: number; ok: boolean; error?: string; solicitudId?: string }[] = [];
    const creadas: string[] = [];
    await this.prisma.$transaction(async (tx) => {
      for (const f of filas) {
        if (!f.entrada) continue;
        const v = validarSolicitud(f.entrada, cat);
        if (!v.valor) { resultado.push({ fila: f.fila, ok: false, error: v.errores.join('. ') }); continue; }
        const dup = await tx.solicitud.findFirst({ where: { cedula: v.valor.cedula, tipoExamenId: v.valor.tipoExamenId, fechaCita: v.valor.fechaCita, eliminado: false }, select: { consecutivo: true } });
        if (dup) { resultado.push({ fila: f.fila, ok: false, error: `Ya existe la solicitud #${dup.consecutivo}` }); continue; }
        const s = await this.solicitudes.insertar(tx, v.valor, u.id, 'PLANTILLA', carga.id);
        creadas.push(s.id);
        resultado.push({ fila: f.fila, ok: true, solicitudId: s.id });
      }
      await tx.cargaPlantilla.update({ where: { id }, data: { estado: 'CONFIRMADA', confirmadaEn: new Date(), filasValidas: creadas.length } });
      await this.audit.registrar({ usuarioId: u.id, accion: 'PLANTILLA_CARGADA', entidad: 'carga_plantilla', entidadId: id, detalle: { archivo: carga.archivoNombre, creadas: creadas.length, solicitudes: creadas }, ip }, tx);
    }, { timeout: 60_000 });
    void (async () => { for (const sid of creadas) await this.solicitudes.enviarCorreo(sid); })();
    return { creadas: creadas.length, resultado };
  }

  async descartar(id: string, u: UsuarioSesion) {
    const carga = await this.prisma.cargaPlantilla.findUnique({ where: { id } });
    if (!carga || carga.usuarioId !== u.id) throw new ForbiddenException();
    if (carga.estado === 'BORRADOR') await this.prisma.cargaPlantilla.update({ where: { id }, data: { estado: 'DESCARTADA' } });
    return { ok: true };
  }

  historial(u: UsuarioSesion) {
    return this.prisma.cargaPlantilla.findMany({
      where: u.rol === 'USUARIO' ? { usuarioId: u.id } : {},
      select: { id: true, archivoNombre: true, estado: true, filasTotal: true, filasValidas: true, filasConError: true, createdAt: true, confirmadaEn: true, usuario: { select: { nombre: true } } },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }
}
