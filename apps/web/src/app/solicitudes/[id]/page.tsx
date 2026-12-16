'use client';
import { use, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Mail, Pencil, RotateCcw, Trash2 } from 'lucide-react';
import { api } from '@/lib/api';
import { useDatos } from '@/lib/usar';
import { useSesion } from '@/lib/sesion';
import type { Alerta, Atencion, Solicitud } from '@/lib/tipos';
import { APTITUD, CORREO, ESTADO_ATENCION, ESTADO_CRUCE, SEVERIDAD, fecha, fechaHora, hora, pesos } from '@/lib/formato';
import { FormularioResultado } from '@/components/resultado';
import { Aviso, Campo, Cargando, Dato, Encabezado, Modal, Tarjeta, TituloTarjeta, useToast } from '@/components/ui';

type Detalle = Solicitud & {
  atenciones: (Atencion & { informe: { id: string; archivoNombre: string; createdAt: string } })[];
  alertas: Alerta[];
  historial: { id: string; accion: string; createdAt: string; detalle: unknown; usuario: { nombre: string } | null }[];
};

export default function DetalleSolicitud({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { esAdmin } = useSesion();
  const router = useRouter();
  const toast = useToast();
  const { datos: s, error, recargar } = useDatos<Detalle>(`/solicitudes/${id}`);
  const [eliminar, setEliminar] = useState(false);
  const [motivo, setMotivo] = useState('');
  const [ocupado, setOcupado] = useState(false);

  if (error) return <Aviso tipo="error">{error}</Aviso>;
  if (!s) return <Cargando />;
  const est = ESTADO_CRUCE[s.estadoCruce];
  const editable = !s.eliminado && (esAdmin || ['PENDIENTE', 'NO_REPORTADO'].includes(s.estadoCruce));

  async function accion(fn: () => Promise<unknown>, ok: string) {
    setOcupado(true);
    try { await fn(); toast('exito', ok); await recargar(); } catch (e) { toast('error', (e as Error).message); } finally { setOcupado(false); }
  }

  return (
    <>
      <Link href="/solicitudes" className="btn btn-fantasma btn-sm mb-3"><ArrowLeft className="size-4" />Volver a registros</Link>
      <Encabezado kicker={`Solicitud #${s.consecutivo} · ${s.origen === 'PLANTILLA' ? 'carga masiva' : 'formulario'}`} titulo={s.nombre}
        descripcion={<span className="flex flex-wrap items-center gap-2">CC {s.cedula} · {s.tipoExamen.nombre}
          {s.eliminado ? <span className="chip chip-navy">Eliminada</span> : <span className={est.clase} title={est.ayuda}>{est.texto}</span>}</span>}>
        {editable && <Link href={`/solicitudes/${s.id}/editar`} className="btn btn-secundario"><Pencil className="size-4" />Editar</Link>}
        {!s.eliminado && <button className="btn btn-secundario" disabled={ocupado} onClick={() => accion(() => api(`/solicitudes/${s.id}/reenviar-correo`, { method: 'POST' }), `Correo reenviado a ${s.correo}`)}><Mail className="size-4" />Reenviar correo</button>}
        {esAdmin && !s.eliminado && <button className="btn btn-peligro" onClick={() => setEliminar(true)}><Trash2 className="size-4" />Eliminar</button>}
        {esAdmin && s.eliminado && <button className="btn btn-secundario" disabled={ocupado} onClick={() => accion(() => api(`/solicitudes/${s.id}/restaurar`, { method: 'POST' }), 'Registro restaurado')}><RotateCcw className="size-4" />Restaurar</button>}
      </Encabezado>

      {s.eliminado && <div className="mb-5"><Aviso tipo="error" titulo="Registro eliminado">{fechaHora(s.eliminadoEn)} · Motivo: {s.eliminadoMotivo}</Aviso></div>}
      {!editable && !s.eliminado && !esAdmin && <div className="mb-5"><Aviso>Este registro ya se cruzó con la IPS. Si necesitas corregir algo, pídeselo a un administrador.</Aviso></div>}

      <div className="grid gap-6 xl:grid-cols-[1fr_1fr_1fr]">
        <Tarjeta acento="teal" className="p-6">
          <TituloTarjeta kicker="Trabajador" titulo="Datos personales" />
          <Dato etiqueta="Cédula">{s.cedula}</Dato>
          <Dato etiqueta="Nombre">{s.nombre}</Dato>
          <Dato etiqueta="Correo">{s.correo}</Dato>
          <Dato etiqueta="Celular">{s.celular}</Dato>
          <Dato etiqueta="Cargo">{s.cargo.nombre}</Dato>
          <Dato etiqueta="Sede-contrato">{s.sedeContrato.codigo} - {s.sedeContrato.nombre}</Dato>
        </Tarjeta>
        <Tarjeta acento="naranja" className="p-6">
          <TituloTarjeta kicker="Cita" titulo={`${fecha(s.fechaCita)} · ${hora(s.horaCita)}`} />
          <Dato etiqueta="Lugar">{s.sedeIps.nombre}<br /><span className="text-sec">{s.sedeIps.direccion}, {s.ciudad.nombre}</span></Dato>
          <Dato etiqueta="Exámenes">
            <span className="mt-1 flex flex-wrap gap-1.5">{s.examenes.map((e) => <span key={e.examenId} className="chip">{e.examen.nombre}</span>)}</span>
          </Dato>
          <Dato etiqueta="Indicaciones">{s.indicaciones || '—'}</Dato>
          <Dato etiqueta="Correo al trabajador">
            <span className={CORREO[s.correoEstado].clase}>{CORREO[s.correoEstado].texto}</span>
            {s.correoEnviadoEn && <span className="ml-2 text-xs text-meta">{fechaHora(s.correoEnviadoEn)}</span>}
            {s.correoError && <div className="mt-1 text-xs text-rojo">{s.correoError}</div>}
          </Dato>
        </Tarjeta>
        <Tarjeta acento="teal" className="p-6">
          <TituloTarjeta kicker="Registro" titulo="Trazabilidad" />
          <Dato etiqueta="Registrado por">{s.creadoPor.nombre}</Dato>
          <Dato etiqueta="Fecha de registro">{fechaHora(s.createdAt)}</Dato>
          <Dato etiqueta="Estado frente a la IPS"><span className={est.clase}>{est.texto}</span> <span className="text-xs text-meta">{est.ayuda}</span></Dato>
          <Dato etiqueta="Resultado">{s.aptitud ? APTITUD[s.aptitud] : 'Sin definir'}</Dato>
          <Dato etiqueta="Contratado">{s.contratado === null ? 'Sin definir' : s.contratado ? `Sí · ingreso ${fecha(s.fechaIngreso)}` : 'No'}</Dato>
        </Tarjeta>
      </div>

      {esAdmin && !s.eliminado && ['CONCILIADO', 'VERIFICADO'].includes(s.estadoCruce) && (
        <Tarjeta acento="naranja" className="mt-6 p-6">
          <TituloTarjeta kicker="Segundo paso" titulo="Resultado y contratación" />
          <FormularioResultado s={s} compacto onGuardado={() => { toast('exito', 'Resultado guardado'); void recargar(); }} />
        </Tarjeta>
      )}

      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <Tarjeta className="p-6">
          <TituloTarjeta kicker="Informe de la IPS" titulo="Atenciones reportadas" />
          {s.atenciones.length === 0 ? <p className="text-sm text-meta">La IPS aún no reporta esta atención.</p> : (
            <ul className="flex flex-col gap-3">
              {s.atenciones.map((a) => (
                <li key={a.id} className="rounded-xl border border-linea p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-semibold">{a.comprobante} · {fecha(a.fecha)}</div>
                    <span className={ESTADO_ATENCION[a.estado].clase}>{ESTADO_ATENCION[a.estado].texto}</span>
                  </div>
                  <div className="mt-1 text-sm text-sec">{a.nombre} · {a.tipoExamen} · {a.ciudad} · <strong>{pesos(a.total)}</strong></div>
                  <div className="mt-1 text-xs text-meta">{a.informe.archivoNombre}</div>
                  {esAdmin && <Link href={`/ips/atenciones/${a.id}`} className="btn btn-fantasma btn-sm mt-2 -ml-2">Ver verificación</Link>}
                </li>
              ))}
            </ul>
          )}
        </Tarjeta>
        <Tarjeta className="p-6">
          <TituloTarjeta kicker="Cruce" titulo="Alertas" />
          {s.alertas.length === 0 ? <p className="text-sm text-meta">Sin alertas.</p> : (
            <ul className="flex flex-col gap-2.5">
              {s.alertas.map((a) => (
                <li key={a.id} className={`rounded-xl border-l-[5px] bg-papel px-4 py-3 text-sm ${a.estado === 'ABIERTA' ? (a.severidad === 'ALTA' ? 'border-rojo' : a.severidad === 'MEDIA' ? 'border-naranja' : 'border-linea') : 'border-verde opacity-75'}`}>
                  <div className="mb-1 flex flex-wrap gap-2"><span className={SEVERIDAD[a.severidad].clase}>{SEVERIDAD[a.severidad].texto}</span><span className={a.estado === 'ABIERTA' ? 'chip' : 'chip chip-verde'}>{a.estado === 'ABIERTA' ? 'Abierta' : 'Resuelta'}</span></div>
                  {a.mensaje}
                  {a.comentario && <div className="mt-1 text-xs text-meta">Resolución: {a.comentario}</div>}
                </li>
              ))}
            </ul>
          )}
        </Tarjeta>
      </div>

      {esAdmin && s.historial.length > 0 && (
        <Tarjeta className="mt-6 p-6">
          <TituloTarjeta kicker="Auditoría" titulo="Historial de cambios" />
          <ul className="flex flex-col gap-2 text-sm">
            {s.historial.map((h) => (
              <li key={h.id} className="flex flex-wrap gap-x-3 border-b border-linea pb-2 last:border-0">
                <span className="text-meta">{fechaHora(h.createdAt)}</span><span className="chip">{h.accion}</span><span className="font-semibold">{h.usuario?.nombre ?? 'Sistema'}</span>
                {h.accion === 'EDITAR' && h.detalle ? <span className="w-full text-xs text-sec">{Object.keys(h.detalle as object).join(', ')}</span> : null}
              </li>
            ))}
          </ul>
        </Tarjeta>
      )}

      <Modal abierto={eliminar} onCerrar={() => setEliminar(false)} kicker="Eliminar registro" titulo={`Solicitud #${s.consecutivo}`}>
        <p className="mb-4 text-sm text-sec">El registro no se borra: queda marcado como eliminado, con el motivo y tu usuario en la auditoría. Se puede restaurar.</p>
        <Campo etiqueta="Motivo" requerido>
          <textarea className="entrada min-h-24" value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Por ejemplo: registro duplicado, la persona no asistió…" />
        </Campo>
        <div className="mt-5 flex justify-end gap-2">
          <button className="btn btn-secundario" onClick={() => setEliminar(false)}>Cancelar</button>
          <button className="btn btn-peligro" disabled={ocupado || motivo.trim().length < 5}
            onClick={() => accion(() => api(`/solicitudes/${s.id}/eliminar`, { method: 'POST', json: { motivo } }), 'Registro eliminado').then(() => { setEliminar(false); router.push('/solicitudes'); })}>
            <Trash2 className="size-4" />Eliminar
          </button>
        </div>
      </Modal>
    </>
  );
}
