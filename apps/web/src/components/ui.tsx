'use client';
import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Info, Loader2, X, XCircle } from 'lucide-react';

/** Encabezado de página: kicker, titular en Anton y regla de color naranja → teal. */
export function Encabezado({ kicker, titulo, children, descripcion }: { kicker: string; titulo: React.ReactNode; descripcion?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <header className="mb-7 flex flex-wrap items-end justify-between gap-4">
      <div>
        <div className="kicker">{kicker}</div>
        <h1 className="titular mt-1 text-[2.4rem] text-tinta">{titulo}</h1>
        <div className="regla mt-3" />
        {descripcion && <p className="mt-3 max-w-3xl text-sec">{descripcion}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </header>
  );
}

export function Tarjeta({ children, className = '', acento }: { children: React.ReactNode; className?: string; acento?: 'teal' | 'naranja' }) {
  const a = acento === 'teal' ? 'tarjeta-acento' : acento === 'naranja' ? 'tarjeta-acento-naranja' : '';
  return <section className={`tarjeta ${a} ${className}`}>{children}</section>;
}

export function TituloTarjeta({ kicker, titulo, children }: { kicker?: string; titulo: string; children?: React.ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
      <div>
        {kicker && <div className="kicker">{kicker}</div>}
        <h2 className="titular text-xl text-tinta">{titulo}</h2>
      </div>
      {children}
    </div>
  );
}

export function Campo({ etiqueta, error, ayuda, children, className = '', requerido }: { etiqueta: string; error?: string | null; ayuda?: string; children: React.ReactNode; className?: string; requerido?: boolean }) {
  return (
    <label className={`campo ${className}`}>
      <span className="etiqueta">{etiqueta}{requerido && <span className="text-naranja-prof"> *</span>}</span>
      {children}
      {error ? <span className="error-campo">{error}</span> : ayuda ? <span className="ayuda">{ayuda}</span> : null}
    </label>
  );
}

export function Cifra({ valor, etiqueta, color = 'teal' }: { valor: React.ReactNode; etiqueta: string; color?: 'teal' | 'naranja' | 'verde' | 'tinta' | 'rojo' }) {
  const c = { teal: 'text-teal', naranja: 'text-naranja-prof', verde: 'text-verde', tinta: 'text-tinta', rojo: 'text-rojo' }[color];
  return (
    <div>
      <div className={`cifra text-5xl ${c}`}>{valor}</div>
      <div className="etiqueta mt-2 text-tinta">{etiqueta}</div>
    </div>
  );
}

export function Cargando({ texto = 'Cargando…' }: { texto?: string }) {
  return <div className="flex items-center gap-2 p-8 text-meta"><Loader2 className="size-5 animate-spin" />{texto}</div>;
}

export function Vacio({ titulo, children, icono }: { titulo: string; children?: React.ReactNode; icono?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-12 text-center">
      {icono && <div className="mb-1 text-teal">{icono}</div>}
      <div className="titular text-lg">{titulo}</div>
      {children && <div className="max-w-md text-sm text-sec">{children}</div>}
    </div>
  );
}

export function Aviso({ tipo = 'info', children, titulo }: { tipo?: 'info' | 'error' | 'exito' | 'alerta'; titulo?: string; children: React.ReactNode }) {
  const est = {
    info: { borde: 'border-teal', fondo: 'bg-[#e9f6f8]', icono: <Info className="size-5 text-teal" /> },
    error: { borde: 'border-rojo', fondo: 'bg-[#fbeceb]', icono: <XCircle className="size-5 text-rojo" /> },
    exito: { borde: 'border-verde', fondo: 'bg-[#e8f6f3]', icono: <CheckCircle2 className="size-5 text-verde" /> },
    alerta: { borde: 'border-naranja', fondo: 'bg-[#fff4ec]', icono: <AlertTriangle className="size-5 text-naranja-prof" /> },
  }[tipo];
  return (
    <div className={`flex gap-3 rounded-xl border-l-[5px] ${est.borde} ${est.fondo} px-4 py-3 text-sm`} role={tipo === 'error' ? 'alert' : 'status'}>
      <div className="mt-0.5 shrink-0">{est.icono}</div>
      <div>{titulo && <div className="font-bold">{titulo}</div>}{children}</div>
    </div>
  );
}

export function Modal({ abierto, titulo, kicker, onCerrar, children, ancho = 'max-w-lg' }: { abierto: boolean; titulo: string; kicker?: string; onCerrar: () => void; children: React.ReactNode; ancho?: string }) {
  useEffect(() => {
    if (!abierto) return;
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onCerrar();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [abierto, onCerrar]);
  if (!abierto) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy-2/60 p-4 backdrop-blur-sm" onMouseDown={(e) => e.target === e.currentTarget && onCerrar()}>
      <div className={`tarjeta tarjeta-acento w-full ${ancho} max-h-[90vh] overflow-y-auto p-6`} role="dialog" aria-modal="true" aria-label={titulo}>
        <div className="mb-4 flex items-start justify-between gap-4">
          <div>
            {kicker && <div className="kicker">{kicker}</div>}
            <h2 className="titular text-2xl">{titulo}</h2>
          </div>
          <button className="btn-fantasma rounded-lg" onClick={onCerrar} aria-label="Cerrar"><X className="size-5" /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ Avisos flotantes
interface Toast { id: number; tipo: 'exito' | 'error' | 'info'; texto: string }
const ToastCtx = createContext<(tipo: Toast['tipo'], texto: string) => void>(() => undefined);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<Toast[]>([]);
  const mostrar = useCallback((tipo: Toast['tipo'], texto: string) => {
    const id = Date.now() + Math.random();
    setItems((x) => [...x, { id, tipo, texto }]);
    setTimeout(() => setItems((x) => x.filter((t) => t.id !== id)), tipo === 'error' ? 7000 : 4500);
  }, []);
  return (
    <ToastCtx.Provider value={mostrar}>
      {children}
      <div className="fixed bottom-5 right-5 z-[60] flex w-[min(420px,calc(100vw-2.5rem))] flex-col gap-2">
        {items.map((t) => (
          <div key={t.id} className={`tarjeta flex items-start gap-3 border-l-[5px] px-4 py-3 text-sm ${t.tipo === 'error' ? 'border-l-rojo' : t.tipo === 'exito' ? 'border-l-verde' : 'border-l-teal'}`}>
            {t.tipo === 'error' ? <XCircle className="size-5 shrink-0 text-rojo" /> : t.tipo === 'exito' ? <CheckCircle2 className="size-5 shrink-0 text-verde" /> : <Info className="size-5 shrink-0 text-teal" />}
            <span>{t.texto}</span>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}
export const useToast = () => useContext(ToastCtx);

export function Paginacion({ pagina, total, tamano, onCambiar }: { pagina: number; total: number; tamano: number; onCambiar: (p: number) => void }) {
  const paginas = Math.max(1, Math.ceil(total / tamano));
  if (paginas <= 1) return <div className="px-4 py-3 text-sm text-meta">{total} registro{total === 1 ? '' : 's'}</div>;
  return (
    <div className="flex items-center justify-between gap-3 px-4 py-3 text-sm text-meta">
      <span>{total} registros · página {pagina} de {paginas}</span>
      <div className="flex gap-2">
        <button className="btn btn-secundario btn-sm" disabled={pagina <= 1} onClick={() => onCambiar(pagina - 1)}>Anterior</button>
        <button className="btn btn-secundario btn-sm" disabled={pagina >= paginas} onClick={() => onCambiar(pagina + 1)}>Siguiente</button>
      </div>
    </div>
  );
}

/** Fila etiqueta/valor para fichas de detalle. */
export function Dato({ etiqueta, children }: { etiqueta: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 border-b border-linea py-2.5 last:border-0">
      <span className="etiqueta">{etiqueta}</span>
      <span className="text-[0.95rem]">{children}</span>
    </div>
  );
}
