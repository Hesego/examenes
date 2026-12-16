const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

/** "2026-11-03" o ISO → "3 nov 2026" (las fechas sin hora se leen en UTC). */
export function fecha(v: string | null | undefined): string {
  if (!v) return '—';
  const d = new Date(v);
  if (isNaN(d.getTime())) return v;
  return `${d.getUTCDate()} ${MESES[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

export function fechaHora(v: string | null | undefined): string {
  if (!v) return '—';
  return new Date(v).toLocaleString('es-CO', { timeZone: 'America/Bogota', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
}

export const isoDia = (v: string | null | undefined) => (v ? v.slice(0, 10) : '');

export function hora(h: string): string {
  const m = /^(\d{1,2}):(\d{2})$/.exec(h);
  if (!m) return h;
  const hh = +m[1];
  return `${hh % 12 || 12}:${m[2]} ${hh >= 12 ? 'p. m.' : 'a. m.'}`;
}

export const pesos = (n: number | null | undefined) => (n === null || n === undefined ? '—' : `$${n.toLocaleString('es-CO')}`);

export const ESTADO_CRUCE: Record<string, { texto: string; clase: string; ayuda: string }> = {
  PENDIENTE: { texto: 'Pendiente IPS', clase: 'chip', ayuda: 'Aún no aparece en un informe de la IPS' },
  CONCILIADO: { texto: 'Conciliado', clase: 'chip chip-verde', ayuda: 'La IPS la reporta y los datos coinciden' },
  CON_DIFERENCIAS: { texto: 'Con diferencias', clase: 'chip chip-naranja', ayuda: 'La IPS la reporta, pero hay diferencias por verificar' },
  VERIFICADO: { texto: 'Verificado', clase: 'chip chip-teal', ayuda: 'Un administrador confirmó que es la misma persona' },
  RECHAZADO: { texto: 'Rechazado', clase: 'chip chip-rojo', ayuda: 'Un administrador determinó que no corresponde' },
  NO_REPORTADO: { texto: 'No reportado', clase: 'chip chip-rojo', ayuda: 'Pasaron los días de tolerancia y la IPS no la reporta' },
};

export const ESTADO_ATENCION: Record<string, { texto: string; clase: string }> = {
  CONCILIADO: { texto: 'Conciliado', clase: 'chip chip-verde' },
  CON_DIFERENCIAS: { texto: 'Con diferencias', clase: 'chip chip-naranja' },
  NO_REGISTRADO: { texto: 'No registrado', clase: 'chip chip-rojo' },
  DUPLICADO: { texto: 'Doble cobro', clase: 'chip chip-rojo' },
  VERIFICADO: { texto: 'Verificado', clase: 'chip chip-teal' },
  RECHAZADO: { texto: 'Rechazado', clase: 'chip chip-navy' },
};

export const SEVERIDAD: Record<string, { texto: string; clase: string }> = {
  ALTA: { texto: 'Alta', clase: 'chip chip-rojo' },
  MEDIA: { texto: 'Media', clase: 'chip chip-naranja' },
  BAJA: { texto: 'Baja', clase: 'chip' },
};

export const ROL: Record<string, string> = { SUPER_ADMIN: 'Super admin', ADMIN: 'Administrador', USUARIO: 'Usuario' };

export const APTITUD: Record<string, string> = { APTO: 'Apto', NO_APTO: 'No apto', APTO_CON_RESTRICCIONES: 'Apto con restricciones' };

export const CORREO: Record<string, { texto: string; clase: string }> = {
  PENDIENTE: { texto: 'Correo pendiente', clase: 'chip' },
  ENVIADO: { texto: 'Correo enviado', clase: 'chip chip-verde' },
  FALLIDO: { texto: 'Correo fallido', clase: 'chip chip-rojo' },
  OMITIDO: { texto: 'Correo desactivado', clase: 'chip' },
};
