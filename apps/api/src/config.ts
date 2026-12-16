/** Configuración leída de variables de entorno (definidas en el stack de Portainer). */
function env(name: string, fallback?: string): string {
  const v = process.env[name];
  if (v === undefined || v === '') {
    if (fallback !== undefined) return fallback;
    throw new Error(`Falta la variable de entorno ${name}`);
  }
  return v;
}
const bool = (name: string, fallback: boolean) => {
  const v = process.env[name];
  if (v === undefined || v === '') return fallback;
  return ['1', 'true', 'yes', 'si', 'sí'].includes(v.toLowerCase());
};
const int = (name: string, fallback: number) => {
  const v = Number(process.env[name]);
  return Number.isFinite(v) && process.env[name] !== '' && process.env[name] !== undefined ? v : fallback;
};

export const config = {
  get port() { return int('API_PORT', 4000); },
  get publicUrl() { return env('PUBLIC_URL', 'http://localhost:3000').replace(/\/$/, ''); },
  get production() { return process.env.NODE_ENV === 'production'; },
  jwt: {
    get accessSecret() { return env('JWT_ACCESS_SECRET'); },
    get refreshSecret() { return env('JWT_REFRESH_SECRET'); },
    get accessTtl() { return env('JWT_ACCESS_TTL', '15m'); },
    get refreshTtl() { return env('JWT_REFRESH_TTL', '7d'); },
  },
  get cookieSecure() { return bool('COOKIE_SECURE', process.env.NODE_ENV === 'production'); },
  mail: {
    get enabled() { return bool('MAIL_ENABLED', false); },
    get host() { return env('SMTP_HOST', 'smtp.gmail.com'); },
    get port() { return int('SMTP_PORT', 587); },
    get secure() { return bool('SMTP_SECURE', false); },
    get user() { return process.env.SMTP_USER ?? ''; },
    get password() { return process.env.SMTP_PASSWORD ?? ''; },
    get from() { return process.env.SMTP_FROM || process.env.SMTP_USER || ''; },
  },
  cruce: {
    /** Días alrededor de la fecha de la cita en que se acepta la atención de la IPS. */
    get ventanaDias() { return int('CRUCE_VENTANA_DIAS', 30); },
    /** Días después de la cita para alertar que la IPS no la ha reportado. */
    get noReportadoDias() { return int('NO_REPORTADO_DIAS', 15); },
  },
  get alertasCron() { return env('ALERTAS_CRON', '0 6 * * *'); },
  get uploadMaxMb() { return int('UPLOAD_MAX_MB', 10); },
  seguridad: {
    maxIntentos: 5,
    bloqueoMinutos: 15,
  },
};

/** Convierte "15m", "7d", "12h" o segundos a milisegundos. */
export function ttlToMs(ttl: string): number {
  const m = /^(\d+)\s*([smhd]?)$/.exec(ttl.trim());
  if (!m) throw new Error(`TTL inválido: ${ttl}`);
  const n = Number(m[1]);
  const mult = { '': 1000, s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000 }[m[2] as '' | 's' | 'm' | 'h' | 'd'];
  return n * mult;
}
