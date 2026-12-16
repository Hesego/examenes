/** Cliente de la API: cookies httpOnly, cabecera anti-CSRF y renovación automática de la sesión. */

export class ApiError extends Error {
  constructor(message: string, public status: number, public code?: string, public errores?: string[]) {
    super(message);
  }
}

let refrescando: Promise<boolean> | null = null;

async function refrescar(): Promise<boolean> {
  if (!refrescando) {
    refrescando = fetch('/api/auth/refresh', { method: 'POST', credentials: 'same-origin', headers: { 'X-Requested-With': 'rrhh-web' } })
      .then((r) => r.ok)
      .catch(() => false)
      .finally(() => setTimeout(() => (refrescando = null), 0));
  }
  return refrescando;
}

async function leerError(r: Response): Promise<ApiError> {
  let msg = `Error ${r.status}`;
  let code: string | undefined;
  let errores: string[] | undefined;
  try {
    const j = await r.json();
    const m = j.message;
    if (typeof m === 'string') msg = m;
    else if (Array.isArray(m)) msg = m.join('. ');
    else if (m && typeof m === 'object') { msg = m.message ?? msg; code = m.code; errores = m.errores; }
    code = code ?? j.code;
    errores = errores ?? j.errores;
  } catch { /* sin cuerpo */ }
  if (r.status === 413) msg = 'El archivo es demasiado grande';
  return new ApiError(msg, r.status, code, errores);
}

export async function api<T = unknown>(ruta: string, opciones: RequestInit & { json?: unknown } = {}, reintento = true): Promise<T> {
  const { json, headers, ...resto } = opciones;
  const r = await fetch(`/api${ruta}`, {
    credentials: 'same-origin',
    ...resto,
    headers: {
      'X-Requested-With': 'rrhh-web',
      ...(json !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...headers,
    },
    body: json !== undefined ? JSON.stringify(json) : resto.body,
  });
  if (r.status === 401 && reintento && !ruta.startsWith('/auth/login') && !ruta.startsWith('/auth/refresh')) {
    if (await refrescar()) return api<T>(ruta, opciones, false);
    if (typeof window !== 'undefined' && !location.pathname.startsWith('/login')) {
      location.href = `/login?volver=${encodeURIComponent(location.pathname + location.search)}`;
    }
  }
  if (!r.ok) {
    const e = await leerError(r);
    if (e.code === 'PASSWORD_CHANGE_REQUIRED' && typeof window !== 'undefined' && location.pathname !== '/cambiar-password') {
      location.href = '/cambiar-password';
    }
    throw e;
  }
  if (r.status === 204) return undefined as T;
  const ct = r.headers.get('content-type') ?? '';
  return (ct.includes('application/json') ? r.json() : r.text()) as Promise<T>;
}

export async function subir<T = unknown>(ruta: string, archivo: File): Promise<T> {
  const fd = new FormData();
  fd.append('archivo', archivo);
  return api<T>(ruta, { method: 'POST', body: fd });
}

/** Descarga un archivo de la API (con sesión) y lo guarda con el nombre que indique el servidor. */
export async function descargar(ruta: string, nombrePorDefecto: string, reintento = true): Promise<void> {
  const r = await fetch(`/api${ruta}`, { credentials: 'same-origin' });
  if (r.status === 401 && reintento && (await refrescar())) return descargar(ruta, nombrePorDefecto, false);
  if (!r.ok) throw await leerError(r);
  const blob = await r.blob();
  const cd = r.headers.get('content-disposition') ?? '';
  const nombre = /filename="?([^";]+)"?/.exec(cd)?.[1] ?? nombrePorDefecto;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export const qs = (o: Record<string, string | number | undefined | null>) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(o)) if (v !== undefined && v !== null && v !== '') p.set(k, String(v));
  const s = p.toString();
  return s ? `?${s}` : '';
};
