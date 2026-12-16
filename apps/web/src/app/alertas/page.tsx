'use client';
import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { BellOff, Check, Search, Trash2 } from 'lucide-react';
import { api, qs } from '@/lib/api';
import { useDatos } from '@/lib/usar';
import { useSesion } from '@/lib/sesion';
import type { Alerta, Paginado } from '@/lib/tipos';
import { SEVERIDAD, fechaHora } from '@/lib/formato';
import { Aviso, Campo, Cargando, Encabezado, Modal, Paginacion, Tarjeta, Vacio, useToast } from '@/components/ui';

function Alertas() {
  const { esAdmin, esSuper } = useSesion();
  const params = useSearchParams();
  const router = useRouter();
  const toast = useToast();
  const filtros = { estado: params.get('estado') ?? 'ABIERTA', tipo: params.get('tipo') ?? '', severidad: params.get('severidad') ?? '', q: params.get('q') ?? '', pagina: params.get('pagina') ?? '1' };
  const { datos, cargando, error, recargar } = useDatos<Paginado<Alerta>>(`/alertas${qs(filtros)}`);
  const { datos: tipos } = useDatos<Record<string, string>>('/alertas/tipos');
  const [q, setQ] = useState(filtros.q);
  const [resolver, setResolver] = useState<Alerta | null>(null);
  const [comentario, setComentario] = useState('');
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [borrar, setBorrar] = useState<string[] | null>(null);
  const [motivo, setMotivo] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const marcar = (id: string) => setSel((p) => { const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const idsPagina = datos?.items.map((a) => a.id) ?? [];
  const todaPagina = idsPagina.length > 0 && idsPagina.every((x) => sel.has(x));
  const ir = (c: Partial<typeof filtros>) => router.replace(`/alertas${qs({ ...filtros, pagina: '1', ...c })}`);

  async function guardar() {
    if (!resolver) return;
    try {
      await api(`/alertas/${resolver.id}/resolver`, { method: 'POST', json: { comentario } });
      toast('exito', 'Alerta resuelta');
      setResolver(null); setComentario('');
      void recargar();
    } catch (e) { toast('error', (e as Error).message); }
  }

  async function eliminar() {
    if (!borrar) return;
    setOcupado(true);
    try {
      const r = await api<{ eliminadas: number }>('/alertas/eliminar', { method: 'POST', json: { ids: borrar, motivo } });
      toast('exito', `${r.eliminadas} ${r.eliminadas === 1 ? 'alerta eliminada' : 'alertas eliminadas'}`);
      setSel((p) => { const n = new Set(p); borrar.forEach((x) => n.delete(x)); return n; });
      setBorrar(null); setMotivo('');
      void recargar();
    } catch (e) { toast('error', (e as Error).message); } finally { setOcupado(false); }
  }

  return (
    <>
      <Encabezado kicker="Cruce con la IPS" titulo={<>Alertas <span className="text-naranja-prof">por revisar</span></>}
        descripcion={esAdmin ? 'Diferencias entre lo registrado por Hesego y lo que reporta la IPS. Las de identidad se resuelven desde la verificación de la atención.' : 'Diferencias encontradas en las personas que registraste. Un administrador las revisa y resuelve.'} />

      <Tarjeta className="mb-5 p-4">
        <div className="grid gap-3 md:grid-cols-[2fr_1fr_1fr_1fr]">
          <form onSubmit={(e) => { e.preventDefault(); ir({ q }); }} className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-meta" />
            <input className="entrada pl-9" placeholder="Buscar por cédula o texto" value={q} onChange={(e) => setQ(e.target.value)} />
          </form>
          <select className="entrada" value={filtros.estado} onChange={(e) => ir({ estado: e.target.value })} aria-label="Estado">
            <option value="ABIERTA">Abiertas</option><option value="RESUELTA">Resueltas</option><option value="TODAS">Todas</option>
          </select>
          <select className="entrada" value={filtros.severidad} onChange={(e) => ir({ severidad: e.target.value })} aria-label="Severidad">
            <option value="">Toda severidad</option><option value="ALTA">Alta</option><option value="MEDIA">Media</option><option value="BAJA">Baja</option>
          </select>
          <select className="entrada" value={filtros.tipo} onChange={(e) => ir({ tipo: e.target.value })} aria-label="Tipo">
            <option value="">Todos los tipos</option>
            {tipos && Object.entries(tipos).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </div>
      </Tarjeta>

      {error && <Aviso tipo="error">{error}</Aviso>}
      <Tarjeta className="overflow-hidden">
        {esSuper && !!datos?.items.length && (
          <div className="flex flex-wrap items-center gap-3 border-b border-linea px-5 py-3 text-sm">
            <label className="inline-flex cursor-pointer items-center gap-2">
              <input type="checkbox" className="size-4 accent-teal" checked={todaPagina}
                onChange={() => setSel((p) => { const n = new Set(p); idsPagina.forEach((x) => (todaPagina ? n.delete(x) : n.add(x))); return n; })} />
              Seleccionar esta página
            </label>
            {sel.size > 0 && <>
              <span className="text-meta">{sel.size} seleccionadas</span>
              <button className="btn btn-fantasma btn-sm" onClick={() => setSel(new Set())}>Quitar selección</button>
              <button className="btn btn-peligro btn-sm ml-auto" onClick={() => setBorrar([...sel])}><Trash2 className="size-4" />Eliminar seleccionadas</button>
            </>}
          </div>
        )}
        {cargando && !datos ? <Cargando /> : !datos?.items.length ? (
          <Vacio titulo="Sin alertas" icono={<BellOff className="size-8" />}>No hay alertas con estos filtros.</Vacio>
        ) : (
          <ul className="divide-y divide-linea">
            {datos.items.map((a) => (
              <li key={a.id} className="flex flex-wrap items-start gap-4 px-5 py-4">
                {esSuper && <input type="checkbox" className="mt-3 size-4 shrink-0 accent-teal" checked={sel.has(a.id)} onChange={() => marcar(a.id)} aria-label="Seleccionar alerta" />}
                <div className={`mt-1 h-10 w-1.5 shrink-0 rounded-full ${a.estado === 'RESUELTA' ? 'bg-verde' : a.severidad === 'ALTA' ? 'bg-rojo' : a.severidad === 'MEDIA' ? 'bg-naranja' : 'bg-linea'}`} />
                <div className="min-w-0 flex-1">
                  <div className="mb-1 flex flex-wrap items-center gap-2">
                    <span className={SEVERIDAD[a.severidad].clase}>{SEVERIDAD[a.severidad].texto}</span>
                    <span className="font-semibold">{tipos?.[a.tipo] ?? a.tipo}</span>
                    <span className="text-xs text-meta">{fechaHora(a.createdAt)}</span>
                    {a.estado === 'RESUELTA' && <span className="chip chip-verde">Resuelta</span>}
                  </div>
                  <p className="text-[0.95rem]">{a.mensaje}</p>
                  <div className="mt-1 flex flex-wrap gap-x-4 text-xs text-meta">
                    {a.solicitud && <Link href={`/solicitudes/${a.solicitud.id}`} className="text-teal underline">Registro #{a.solicitud.consecutivo} · {a.solicitud.nombre} · registró {a.solicitud.creadoPor.nombre}</Link>}
                    {a.atencion && esAdmin && <Link href={`/ips/atenciones/${a.atencion.id}`} className="text-teal underline">Atención IPS {a.atencion.comprobante}</Link>}
                  </div>
                  {a.comentario && <div className="mt-1 text-xs text-sec">Resolución: {a.comentario}</div>}
                </div>
                {esAdmin && (a.estado === 'ABIERTA' || esSuper) && (
                  <div className="flex gap-2">
                    {a.estado === 'ABIERTA' && a.atencion && <Link href={`/ips/atenciones/${a.atencion.id}`} className="btn btn-secundario btn-sm">Verificar</Link>}
                    {a.estado === 'ABIERTA' && <button className="btn btn-primario btn-sm" onClick={() => setResolver(a)}><Check className="size-4" />Resolver</button>}
                    {esSuper && <button className="btn btn-secundario btn-sm" title="Eliminar alerta" aria-label="Eliminar alerta" onClick={() => setBorrar([a.id])}><Trash2 className="size-4 text-rojo" /></button>}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
        {datos && <Paginacion pagina={datos.pagina} total={datos.total} tamano={datos.tamano} onCambiar={(p) => router.replace(`/alertas${qs({ ...filtros, pagina: p })}`)} />}
      </Tarjeta>

      <Modal abierto={!!resolver} onCerrar={() => setResolver(null)} kicker="Resolver alerta" titulo={tipos?.[resolver?.tipo ?? ''] ?? 'Alerta'}>
        <p className="mb-4 text-sm text-sec">{resolver?.mensaje}</p>
        <Campo etiqueta="¿Cómo se resolvió?" requerido>
          <textarea className="entrada min-h-24" value={comentario} onChange={(e) => setComentario(e.target.value)} />
        </Campo>
        <div className="mt-5 flex justify-end gap-2">
          <button className="btn btn-secundario" onClick={() => setResolver(null)}>Cancelar</button>
          <button className="btn btn-primario" disabled={comentario.trim().length < 5} onClick={guardar}>Marcar como resuelta</button>
        </div>
      </Modal>

      <Modal abierto={!!borrar} onCerrar={() => setBorrar(null)} kicker="Eliminar alertas" titulo={borrar?.length === 1 ? 'Eliminar 1 alerta' : `Eliminar ${borrar?.length ?? 0} alertas`}>
        <p className="mb-4 text-sm text-sec">Se borran definitivamente. No cambia el estado de los registros ni de las atenciones de la IPS relacionadas. Queda una copia en la auditoría. No se puede deshacer.</p>
        <Campo etiqueta="Motivo" requerido>
          <textarea className="entrada min-h-24" value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Por ejemplo: alertas de pruebas…" />
        </Campo>
        <div className="mt-5 flex justify-end gap-2">
          <button className="btn btn-secundario" onClick={() => setBorrar(null)}>Cancelar</button>
          <button className="btn btn-peligro" disabled={ocupado || motivo.trim().length < 5} onClick={eliminar}><Trash2 className="size-4" />Eliminar definitivamente</button>
        </div>
      </Modal>
    </>
  );
}

export default function Pagina() {
  return <Suspense><Alertas /></Suspense>;
}
