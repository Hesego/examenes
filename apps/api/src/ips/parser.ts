import type { Worksheet } from 'exceljs';
import { normalizar, reparar } from '../common/texto';
import { numero, texto, valorCelda } from '../common/excel';
import { parsearFecha } from '../common/fechas';
import { limpiarCedula } from '../common/texto';

/** Una fila del "Informe de atenciones" que envía la IPS. */
export interface FilaIps {
  fila: number;
  documento: string;
  comprobante: string;
  fecha: Date | null;
  empresa: string;
  centroCosto: string | null;
  ciudad: string;
  nombre: string;
  ocupacion: string;
  tipoExamen: string;
  examenes: Record<string, number>;
  total: number;
}

const FIJAS = {
  documento: 'DOCUMENTO',
  comprobante: 'COMPROBANTE DE ATENCION',
  fecha: 'FECHA',
  empresa: 'EMPRESA',
  ciudad: 'CIUDAD',
  nombre: 'NOMBRE',
  cruce: 'CRUCE',
  ocupacion: 'OCUPACION',
  tipoExamen: 'TIPO DE EXAMEN',
} as const;

/**
 * Lee el informe de la IPS. El encabezado se busca por el texto "Documento" en las primeras 20 filas
 * (en el formato actual está en la fila 5). Lee todas las filas, aunque el archivo venga con un filtro aplicado.
 * Las columnas de exámenes son las que están entre "Tipo de examen" y "TOTAL".
 */
export function leerInformeIps(ws: Worksheet): { filas: FilaIps[]; examenes: string[]; errores: string[] } {
  let filaEnc = 0;
  for (let r = 1; r <= Math.min(20, ws.rowCount); r++) {
    if (normalizar(texto(ws.getRow(r).getCell(1))) === FIJAS.documento) { filaEnc = r; break; }
  }
  if (!filaEnc) {
    // Búsqueda más amplia: cualquier columna
    for (let r = 1; r <= Math.min(20, ws.rowCount) && !filaEnc; r++) {
      ws.getRow(r).eachCell((c) => { if (!filaEnc && normalizar(texto(c)) === FIJAS.documento) filaEnc = r; });
    }
  }
  if (!filaEnc) return { filas: [], examenes: [], errores: ['No se encontró el encabezado "Documento". Verifique que sea el informe de atenciones de la IPS.'] };

  const enc = ws.getRow(filaEnc);
  const cols = new Map<string, number>();
  const titulos: { col: number; titulo: string }[] = [];
  enc.eachCell((c, col) => {
    const t = reparar(texto(c)).trim();
    if (!t) return;
    titulos.push({ col, titulo: t });
    cols.set(normalizar(t), col);
  });
  const errores: string[] = [];
  const col: Partial<Record<keyof typeof FIJAS, number>> = {};
  for (const [k, t] of Object.entries(FIJAS) as [keyof typeof FIJAS, string][]) {
    const c = cols.get(t);
    if (c) col[k] = c;
    else if (k !== 'cruce' && k !== 'ocupacion') errores.push(`Falta la columna "${t}"`);
  }
  if (errores.length) return { filas: [], examenes: [], errores };

  const colTotal = cols.get('TOTAL') ?? Number.MAX_SAFE_INTEGER;
  const colTipo = col.tipoExamen!;
  const examenesCols = titulos.filter((t) => t.col > colTipo && t.col < colTotal);

  const filas: FilaIps[] = [];
  for (let r = filaEnc + 1; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    const documento = limpiarCedula(valorCelda(row.getCell(col.documento!)));
    if (!documento) continue; // filas vacías y la fila de TOTAL
    const empresa = reparar(texto(row.getCell(col.empresa!)));
    const examenes: Record<string, number> = {};
    let total = 0;
    for (const e of examenesCols) {
      const v = Math.round(numero(row.getCell(e.col)));
      if (v > 0) { examenes[e.titulo] = v; total += v; }
    }
    filas.push({
      fila: r,
      documento,
      comprobante: texto(row.getCell(col.comprobante!)),
      fecha: parsearFecha(valorCelda(row.getCell(col.fecha!))),
      empresa,
      centroCosto: extraerCentroCosto(empresa),
      ciudad: reparar(texto(row.getCell(col.ciudad!))),
      nombre: reparar(texto(row.getCell(col.nombre!))),
      ocupacion: col.ocupacion ? reparar(texto(row.getCell(col.ocupacion))) : '',
      tipoExamen: reparar(texto(row.getCell(col.tipoExamen!))),
      examenes,
      total,
    });
  }
  return { filas, examenes: examenesCols.map((e) => e.titulo), errores: [] };
}

/** "HESEGO INGENIERIA S.A.S./Espinal/Ingresos y Egresos/620/Ctto 2258…" → "620" */
export function extraerCentroCosto(empresa: string): string | null {
  const seg = empresa.split('/').map((s) => s.trim());
  const cod = seg.find((s) => /^\d{2,6}$/.test(s));
  return cod ?? null;
}
