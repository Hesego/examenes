'use client';
import { useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { qs } from '@/lib/api';
import { useDatos } from '@/lib/usar';
import { fechaHora } from '@/lib/formato';
import { Cargando, Encabezado, Modal, Paginacion, Tarjeta, Vacio } from '@/components/ui';

interface Evento { id: string; accion: string; entidad: string; entidadId: string | null; detalle: unknown; ip: string | null; createdAt: string; usuario: { nombre: string; email: string } | null }

export default function Auditoria() {
  const [f, setF] = useState({ accion: '', entidad: '', desde: '', hasta: '', pagina: 1 });
  const { datos, cargando } = useDatos<{ total: number; pagina: number; tamano: number; items: Evento[]; acciones: string[] }>(`/auditoria${qs(f)}`);
  const [ver, setVer] = useState<Evento | null>(null);
  const set = (c: Partial<typeof f>) => setF({ ...f, pagina: 1, ...c });

  return (
    <>
      <Encabezado kicker="Administración" titulo={<>Registro de <span className="text-teal">auditoría</span></>}
        descripcion="Cada ingreso, creación, edición, eliminación, importación y exportación queda registrado. Este registro no se puede modificar ni borrar." />
      <Tarjeta className="mb-5 p-4">
        <div className="grid gap-3 md:grid-cols-4">
          <select className="entrada" value={f.accion} onChange={(e) => set({ accion: e.target.value })} aria-label="Acción">
            <option value="">Todas las acciones</option>{datos?.acciones.map((a) => <option key={a} value={a}>{a}</option>)}
          </select>
          <select className="entrada" value={f.entidad} onChange={(e) => set({ entidad: e.target.value })} aria-label="Entidad">
            <option value="">Todas las entidades</option>
            {['usuario', 'solicitud', 'carga_plantilla', 'informe_ips', 'atencion_ips', 'alerta', 'tarifa', 'sede_ips', 'sedeContrato', 'cargo', 'ciudad', 'tipoExamen', 'examen', 'auditoria'].map((x) => <option key={x} value={x}>{x}</option>)}
          </select>
          <input className="entrada" type="date" value={f.desde} onChange={(e) => set({ desde: e.target.value })} aria-label="Desde" />
          <input className="entrada" type="date" value={f.hasta} onChange={(e) => set({ hasta: e.target.value })} aria-label="Hasta" />
        </div>
      </Tarjeta>
      <Tarjeta className="overflow-hidden">
        {cargando && !datos ? <Cargando /> : !datos?.items.length ? <Vacio titulo="Sin eventos" icono={<ShieldCheck className="size-8" />} /> : (
          <div className="overflow-x-auto">
            <table className="tabla">
              <thead><tr><th>Fecha</th><th>Usuario</th><th>Acción</th><th>Entidad</th><th>IP</th><th>Detalle</th></tr></thead>
              <tbody>
                {datos.items.map((e) => (
                  <tr key={e.id} className={e.detalle ? 'clic' : ''} onClick={() => e.detalle && setVer(e)}>
                    <td className="whitespace-nowrap text-sm">{fechaHora(e.createdAt)}</td>
                    <td><div className="text-sm font-semibold">{e.usuario?.nombre ?? 'Sistema'}</div><div className="text-xs text-meta">{e.usuario?.email}</div></td>
                    <td><span className="chip">{e.accion}</span></td>
                    <td className="text-sm">{e.entidad}</td>
                    <td className="text-xs text-meta">{e.ip ?? '—'}</td>
                    <td className="max-w-96 truncate text-xs text-sec">{e.detalle ? JSON.stringify(e.detalle) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {datos && <Paginacion pagina={datos.pagina} total={datos.total} tamano={datos.tamano} onCambiar={(p) => setF({ ...f, pagina: p })} />}
      </Tarjeta>
      <Modal abierto={!!ver} onCerrar={() => setVer(null)} kicker={ver?.entidad} titulo={ver?.accion ?? ''} ancho="max-w-3xl">
        <div className="mb-2 text-sm text-meta">{fechaHora(ver?.createdAt)} · {ver?.usuario?.nombre ?? 'Sistema'} · {ver?.entidadId}</div>
        <pre className="max-h-[60vh] overflow-auto rounded-xl bg-papel p-4 text-xs">{JSON.stringify(ver?.detalle, null, 2)}</pre>
      </Modal>
    </>
  );
}
