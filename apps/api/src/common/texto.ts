/** Utilidades de normalización de texto para comparar datos de Hesego con los de la IPS. */

/** Mayúsculas, sin tildes, sin signos y con espacios simples. Corrige el mojibake típico (Ã‘ → Ñ). */
export function normalizar(s: string | null | undefined): string {
  if (!s) return '';
  return reparar(String(s))
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9Ñ ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Repara textos UTF-8 leídos como Latin-1 (p. ej. "NUÃ‘EZ"). */
export function reparar(s: string): string {
  if (!/[ÃÂ]/.test(s)) return s;
  try {
    const bytes = Uint8Array.from([...s].map((c) => c.charCodeAt(0) & 0xff));
    const out = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    return out;
  } catch {
    return s;
  }
}

export function tokens(s: string | null | undefined): string[] {
  return normalizar(s).split(' ').filter(Boolean);
}

/**
 * Compara dos nombres sin importar el orden de las palabras ni las tildes.
 * Coinciden si todas las palabras del nombre más corto están en el más largo
 * (la IPS a veces omite el segundo apellido o invierte nombres y apellidos).
 */
export function compararNombres(a: string, b: string): { coincide: boolean; similitud: number } {
  const ta = new Set(tokens(a));
  const tb = new Set(tokens(b));
  if (!ta.size || !tb.size) return { coincide: false, similitud: 0 };
  const [corto, largo] = ta.size <= tb.size ? [ta, tb] : [tb, ta];
  let comunes = 0;
  for (const t of corto) if (largo.has(t)) comunes++;
  const similitud = comunes / Math.max(ta.size, tb.size);
  return { coincide: comunes === corto.size && corto.size >= 2, similitud: Math.round(similitud * 100) / 100 };
}

export function iguales(a: string | null | undefined, b: string | null | undefined): boolean {
  return normalizar(a) === normalizar(b);
}

/** Cédula solo con dígitos. */
export function limpiarCedula(v: unknown): string {
  return String(v ?? '').replace(/\.0+$/, '').replace(/\D/g, '');
}

/** Celular colombiano: 10 dígitos que empiezan por 3 (acepta prefijo 57). */
export function limpiarCelular(v: unknown): string {
  let d = String(v ?? '').replace(/\.0+$/, '').replace(/\D/g, '');
  if (d.length === 12 && d.startsWith('57')) d = d.slice(2);
  return d;
}

export const esCelularValido = (d: string) => /^3\d{9}$/.test(d);
export const esCorreoValido = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s);
