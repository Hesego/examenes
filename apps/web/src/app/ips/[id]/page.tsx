'use client';
import { use, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Loader2, RefreshCw, Trash2 } from 'lucide-react';
import { api } from '@/lib/api';
import { useDatos } from '@/lib/usar';
import type { Atencion } from '@/lib/tipos';
import { ESTADO_ATENCION, fecha, fechaHora, pesos } from '@/lib/formato';
import { useSesion } from '@/lib/sesion';
import { Aviso, Campo, Cargando, Cifra, Encabezado, Modal, Tarjeta, useToast } from '@/components/ui';

interface Informe {
  id: string; archivoNombre: string; createdAt: string; fechaDesde: string | null; fechaHasta: string | null; totalFilas: number; totalValor: number;
  resumen: { porEstado?: Record<string, number>; alertas?: number; examenesNuevos?: string[]; advertencia?: string | null };
  importadoPor: { nombre: string };
  atenciones: (Atencion & { solicitud: { id: string; consecutivo: number; nombre: string; cedula: string; creadoPor: { nombre: string } } | null })[];
}

export default function DetalleInforme({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const toast = useToast();
  const { datos: inf, error, recargar } = useDatos<Informe>(`/ips/informes/${id}`);
  const [filtro, setFiltro] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const { esSuper } = useSesion();
  const [eliminar, setEliminar] = useState(false);
  const [motivo, setMotivo] = useState('');
  if (error) return <Aviso tipo="error">{error}</Aviso>;
  if (!inf) return <Cargando />;

  const conteo = inf.atenciones.reduce<Record<string, number>>((m, a) => ({ ...m, [a.estado]: (m[a.estado] ?? 0) + 1 }), {});
  const lista = filtro ? inf.atenciones.filter((a) => a.estado === filtro) : inf.atenciones;
  const abiertas = (a: Atencion) => a.alertas.filter((x) => x.estado === 'ABIERTA');

  async function recruzar() {
    setOcupado(true);
    try {
      const r = await api<{ cruzadas: number; revisadas?: number }>(`/ips/informes/${id}/recruzar`, { method: 'POST' });
      toast(r.cruzadas ? 'exito' : 'info', r.cruzadas ? `${r.cruzadas} atenciones encontraron su registro` : 'No se encontraron registros nuevos para las atenciones sin registro');
      void recargar();
    } catch (e) { toast('error', (e as Error).message); } finally { setOcupado(false); }
  }

  async function borrar() {
    setOcupado(true);
    try {
      const r = await api<{ atenciones: number; alertasBorradas: number; solicitudesReabiertas: number }>(`/ips/informes/${id}/eliminar`, { method: 'POST', json: { motivo } });
      toast('exito', `Informe eliminado: ${r.atenciones} atenciones y ${r.alertasBorradas} alertas. ${r.solicitudesReabiertas} registros vuelven a quedar pendientes de cruce.`);
      router.push('/ips');
    } catch (e) { toast('error', (e as Error).message); setOcupado(false); }
  }

  return (
    <>
      <Link href="/ips" className="btn btn-fantasma btn-sm mb-3"><ArrowLeft className="size-4" />Volver a informes</Link>
      <Encabezado kicker={`Informe IPS · importado ${fechaHora(inf.createdAt)} por ${inf.importadoPor.nombre}`} titulo={<span className="text-[2rem]">{inf.archivoNombre}</span>}
        descripcion={`Atenciones del ${fecha(inf.fechaDesde)} al ${fecha(inf.fechaHasta)}`}>
        {(conteo.NO_REGISTRADO ?? 0) > 0 && (
          <button className="btn btn-secundario" onClick={recruzar} disabled={ocupado}>{ocupado ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />}Volver a cruzar las no registradas</button>
        )}
        {esSuper && <button className="btn btn-peligro" onClick={() => setEliminar(true)} disabled={ocupado}><Trash2 className="size-4" />Eliminar informe</button>}
      </Encabezado>

      {inf.resumen.advertencia && <div className="mb-5"><Aviso tipo="alerta">{inf.resumen.advertencia}</Aviso></div>}

      <div className="mb-6 grid gap-5 sm:grid-cols-2 xl:grid-cols-5">
        <Tarjeta acento="teal" className="p-5"><Cifra valor={inf.totalFilas} etiqueta="Atenciones" /></Tarjeta>
        <Tarjeta acento="teal" className="p-5"><Cifra valor={<span className="text-4xl">{pesos(inf.totalValor)}</span>} etiqueta="Valor facturado" color="tinta" /></Tarjeta>
        <Tarjeta acento="teal" className="p-5"><Cifra valor={(conteo.CONCILIADO ?? 0) + (conteo.VERIFICADO ?? 0)} etiqueta="Conciliadas / verificadas" color="verde" /></Tarjeta>
        <Tarjeta acento="naranja" className="p-5"><Cifra valor={conteo.CON_DIFERENCIAS ?? 0} etiqueta="Por verificar" color="naranja" /></Tarjeta>
        <Tarjeta acento="naranja" className="p-5"><Cifra valor={(conteo.NO_REGISTRADO ?? 0) + (conteo.DUPLICADO ?? 0)} etiqueta="Sin registro o doble cobro" color="rojo" /></Tarjeta>
      </div>

      <div className="mb-4 flex flex-wrap gap-2">
        <button className={`chip ${!filtro ? 'chip-navy' : ''}`} onClick={() => setFiltro('')}>Todas ({inf.atenciones.length})</button>
        {Object.entries(ESTADO_ATENCION).filter(([k]) => conteo[k]).map(([k, v]) => (
          <button key={k} className={filtro === k ? v.clase : 'chip'} onClick={() => setFiltro(k)}>{v.texto} ({conteo[k]})</button>
        ))}
      </div>

      <Tarjeta className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="tabla">
            <thead><tr><th>Fila</th><th>Atendido por la IPS</th><th>Registro Hesego</th><th>Examen</th><th>Valor</th><th>Estado</th><th>Alertas abiertas</th></tr></thead>
            <tbody>
              {lista.map((a) => (
                <tr key={a.id} className="clic" onClick={() => router.push(`/ips/atenciones/${a.id}`)}>
                  <td className="text-meta">{a.filaExcel}</td>
                  <td><div className="font-semibold">{a.nombre}</div><div className="text-xs text-meta">CC {a.documento} · {a.comprobante}</div></td>
                  <td>{a.solicitud ? <><div className="font-semibold">#{a.solicitud.consecutivo} {a.solicitud.nombre}</div><div className="text-xs text-meta">Registró {a.solicitud.creadoPor.nombre}</div></> : <span className="text-sm text-rojo">Sin registro</span>}</td>
                  <td className="text-sm">{a.tipoExamen}<div className="text-xs text-meta">{fecha(a.fecha)} · {a.ciudad}</div></td>
                  <td className="whitespace-nowrap font-semibold">{pesos(a.total)}</td>
                  <td><span className={ESTADO_ATENCION[a.estado].clase}>{ESTADO_ATENCION[a.estado].texto}</span></td>
                  <td className="max-w-72 text-xs">{abiertas(a).length ? abiertas(a).map((x) => <div key={x.id} className={x.severidad === 'ALTA' ? 'text-rojo' : x.severidad === 'MEDIA' ? 'text-naranja-prof' : 'text-sec'}>• {x.mensaje.length > 90 ? `${x.mensaje.slice(0, 90)}…` : x.mensaje}</div>) : <span className="text-meta">—</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Tarjeta>

      <Modal abierto={eliminar} onCerrar={() => setEliminar(false)} kicker="Eliminar informe de la IPS" titulo={inf.archivoNombre}>
        <p className="mb-4 text-sm text-sec">
          Se borran definitivamente el informe, sus {inf.atenciones.length} atenciones y todas sus alertas. Los registros de Hesego que solo estaban cruzados con este informe vuelven a quedar pendientes de cruce. Queda constancia en la auditoría. No se puede deshacer.
        </p>
        <Campo etiqueta="Motivo" requerido>
          <textarea className="entrada min-h-24" value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Por ejemplo: informe de prueba, archivo cargado por error…" />
        </Campo>
        <div className="mt-5 flex justify-end gap-2">
          <button className="btn btn-secundario" onClick={() => setEliminar(false)}>Cancelar</button>
          <button className="btn btn-peligro" disabled={ocupado || motivo.trim().length < 5} onClick={borrar}>
            {ocupado ? <Loader2 className="size-4 animate-spin" /> : <Trash2 className="size-4" />}Eliminar definitivamente
          </button>
        </div>
      </Modal>
    </>
  );
}
