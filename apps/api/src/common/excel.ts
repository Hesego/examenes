import type { Cell, CellValue } from 'exceljs';

/** Devuelve el valor "plano" de una celda de ExcelJS (texto, número, fecha), resolviendo fórmulas, hipervínculos y texto enriquecido. */
export function valorCelda(cell: Cell | undefined): string | number | Date | boolean | null {
  if (!cell) return null;
  return plano(cell.value);
}

export function plano(v: CellValue): string | number | Date | boolean | null {
  if (v === null || v === undefined) return null;
  if (typeof v === 'string') return v.trim() === '' ? null : v.trim();
  if (typeof v === 'number' || typeof v === 'boolean' || v instanceof Date) return v;
  if (typeof v === 'object') {
    const o = v as unknown as Record<string, unknown>;
    if ('result' in o) return plano(o.result as CellValue);
    if ('formula' in o || 'sharedFormula' in o) return null;
    if ('richText' in o && Array.isArray(o.richText)) {
      const t = (o.richText as { text: string }[]).map((r) => r.text).join('').trim();
      return t || null;
    }
    if ('text' in o) return plano(o.text as CellValue);
    if ('error' in o) return null;
  }
  return String(v);
}

export function texto(cell: Cell | undefined): string {
  const v = valorCelda(cell);
  if (v === null) return '';
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  return String(v).trim();
}

export function numero(cell: Cell | undefined): number {
  const v = valorCelda(cell);
  if (typeof v === 'number') return v;
  if (typeof v === 'string') {
    const n = Number(v.replace(/[$\s.]/g, '').replace(',', '.'));
    return Number.isFinite(n) ? n : 0;
  }
  return 0;
}

/** Marca de casilla en la plantilla: X, SI, 1, ✓… */
export function marcado(cell: Cell | undefined): boolean {
  const v = valorCelda(cell);
  if (v === true) return true;
  if (typeof v === 'number') return v > 0;
  if (typeof v === 'string') return /^(x|si|sí|s|1|✓|✔|yes)$/i.test(v.trim());
  return false;
}
