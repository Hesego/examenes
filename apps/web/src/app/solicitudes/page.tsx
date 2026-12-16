'use client';
import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ClipboardList, Search, Stethoscope } from 'lucide-react';
import { qs } from '@/lib/api';
import { useDatos } from '@/lib/usar';
import { useSesion } from '@/lib/sesion';
import type { Paginado, Solicitud } from '@/lib/tipos';
import { CORREO, ESTADO_CRUCE, fecha, hora } from '@/lib/formato';
import { Aviso, Cargando, Encabezado, Paginacion, Tarjeta, Vacio } from '@/components/ui';

function Lista() {
  const { esAdmin } = useSesion();
  const params = useSearchParams();
  const router = useRouter();
  const [q, setQ] = useState(params.get('q') ?? '');
  const filtros = {
    q: params.get('q') ?? '', estado: params.get('estado') ?? '', desde: params.get('desde') ?? '', hasta: params.get('hasta') ?? '',
    eliminadas: params.get('eliminadas') ?? '', pagina: params.get('pagina') ?? '1',
  };
  const { datos, cargando, error } = useDatos<Paginado<Solicitud>>(`/solicitudes${qs(filtros)}`);
  const ir = (cambios: Partial<typeof filtros>) => router.replace(`/solicitudes${qs({ ...filtros, pagina: '1', ...cambios })}`);

  return (
    <>
      <Encabezado kicker={esAdmin ? 'Todos los registros' : 'Mis registros'} titulo={<>Personas <span className="text-teal">enviadas a exámenes</span></>}
        descripcion={esAdmin ? 'Registros de todos los usuarios, con su estado frente al informe de la IPS.' : 'Las personas que has registrado a lo largo del tiempo y su estado frente a la IPS.'}>
        <Link href="/solicitudes/nueva" className="btn btn-accion"><Stethoscope className="size-4" />Registrar envío</Link>
      </Encabezado>

      <Tarjeta className="mb-5 p-4">
        <div className="grid gap-3 md:grid-cols-[2fr_1fr_1fr_1fr_auto]">
          <form onSubmit={(e) => { e.preventDefault(); ir({ q }); }} className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-meta" />
            <input className="entrada pl-9" placeholder="Buscar por cédula, nombre o correo" value={q} onChange={(e) => setQ(e.target.value)} />
          </form>
          <select className="entrada" value={filtros.estado} onChange={(e) => ir({ estado: e.target.value })} aria-label="Estado">
            <option value="">Todos los estados</option>
            {Object.entries(ESTADO_CRUCE).map(([k, v]) => <option key={k} value={k}>{v.texto}</option>)}
          </select>
          <input className="entrada" type="date" value={filtros.desde} onChange={(e) => ir({ desde: e.target.value })} aria-label="Cita desde" title="Cita desde" />
          <input className="entrada" type="date" value={filtros.hasta} onChange={(e) => ir({ hasta: e.target.value })} aria-label="Cita hasta" title="Cita hasta" />
          {esAdmin && (
            <label className="flex items-center gap-2 text-sm text-sec">
              <input type="checkbox" className="accent-[var(--color-teal)]" checked={filtros.eliminadas === '1'} onChange={(e) => ir({ eliminadas: e.target.checked ? '1' : '' })} />Eliminadas
            </label>
          )}
        </div>
      </Tarjeta>

      {error && <Aviso tipo="error">{error}</Aviso>}
      <Tarjeta className="overflow-hidden">
        {cargando && !datos ? <Cargando /> : !datos?.items.length ? (
          <Vacio titulo="No hay registros" icono={<ClipboardList className="size-8" />}>
            {filtros.q || filtros.estado ? 'Ningún registro coincide con los filtros.' : 'Registra el primer envío a exámenes o usa la carga masiva.'}
          </Vacio>
        ) : (
          <div className="overflow-x-auto">
            <table className="tabla">
              <thead>
                <tr><th>#</th><th>Trabajador</th><th>Tipo</th><th>Cita</th><th>Sede-contrato</th>{esAdmin && <th>Registró</th>}<th>Estado</th><th>Correo</th></tr>
              </thead>
              <tbody>
                {datos.items.map((s) => (
                  <tr key={s.id} className="clic" onClick={() => router.push(`/solicitudes/${s.id}`)}>
                    <td className="font-[family-name:var(--font-cifra)] font-bold text-teal">{s.consecutivo}</td>
                    <td><div className="font-semibold">{s.nombre}</div><div className="text-xs text-meta">CC {s.cedula}</div></td>
                    <td>{s.tipoExamen.nombre}</td>
                    <td className="whitespace-nowrap">{fecha(s.fechaCita)}<div className="text-xs text-meta">{hora(s.horaCita)} · {s.ciudad.nombre}</div></td>
                    <td className="max-w-56"><span className="font-semibold">{s.sedeContrato.codigo}</span> <span className="text-sec">{s.sedeContrato.nombre}</span></td>
                    {esAdmin && <td className="text-sm">{s.creadoPor.nombre}</td>}
                    <td>{s.eliminado ? <span className="chip chip-navy">Eliminada</span> : <span className={ESTADO_CRUCE[s.estadoCruce].clase} title={ESTADO_CRUCE[s.estadoCruce].ayuda}>{ESTADO_CRUCE[s.estadoCruce].texto}</span>}</td>
                    <td><span className={CORREO[s.correoEstado].clase}>{CORREO[s.correoEstado].texto}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {datos && <Paginacion pagina={datos.pagina} total={datos.total} tamano={datos.tamano} onCambiar={(p) => router.replace(`/solicitudes${qs({ ...filtros, pagina: p })}`)} />}
      </Tarjeta>
    </>
  );
}

export default function Pagina() {
  return <Suspense><Lista /></Suspense>;
}
