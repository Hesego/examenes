'use client';
import { use, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, CheckCircle2, Link2, Loader2, XCircle } from 'lucide-react';
import { api } from '@/lib/api';
import { useDatos } from '@/lib/usar';
import type { Atencion, Solicitud } from '@/lib/tipos';
import { ESTADO_ATENCION, ESTADO_CRUCE, SEVERIDAD, fecha, fechaHora, hora, pesos } from '@/lib/formato';
import { Aviso, Campo, Cargando, Encabezado, Modal, Tarjeta, TituloTarjeta, useToast } from '@/components/ui';

type Detalle = Atencion & {
  informe: { id: string; archivoNombre: string };
  solicitud: Solicitud | null;
  candidatas: { id: string; consecutivo: number; cedula: string; nombre: string; fechaCita: string; estadoCruce: string; tipoExamen: { nombre: string }; ciudad: { nombre: string }; creadoPor: { nombre: string } }[];
};

const norm = (s: string | null | undefined) => (s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();

function Fila({ etiqueta, hesego, ips, comparar = true }: { etiqueta: string; hesego: React.ReactNode; ips: React.ReactNode; comparar?: boolean }) {
  const igual = !comparar || norm(String(hesego)) === norm(String(ips));
  return (
    <tr>
      <th className="!static w-40 !bg-transparent">{etiqueta}</th>
      <td className={igual ? '' : 'bg-[#fff4ec] font-semibold'}>{hesego || '—'}</td>
      <td className={igual ? '' : 'bg-[#fff4ec] font-semibold'}>{ips || '—'}</td>
    </tr>
  );
}

export default function Verificacion({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const toast = useToast();
  const { datos: a, error, setDatos } = useDatos<Detalle>(`/ips/atenciones/${id}`);
  const [decision, setDecision] = useState<'CONFIRMAR' | 'RECHAZAR' | null>(null);
  const [comentario, setComentario] = useState('');
  const [ocupado, setOcupado] = useState(false);

  if (error) return <Aviso tipo="error">{error}</Aviso>;
  if (!a) return <Cargando />;
  const s = a.solicitud;
  const pendiente = ['CON_DIFERENCIAS', 'CONCILIADO', 'NO_REGISTRADO', 'DUPLICADO'].includes(a.estado);
  const examenesHesego = s ? s.examenes.map((e) => e.examen.nombre) : [];
  const todos = [...new Set([...examenesHesego, ...Object.keys(a.examenes)])].sort();

  async function enviar() {
    if (!decision) return;
    setOcupado(true);
    try {
      setDatos(await api<Detalle>(`/ips/atenciones/${id}/verificar`, { method: 'POST', json: { decision, comentario } }));
      toast('exito', decision === 'CONFIRMAR' ? 'Atención verificada' : 'Atención rechazada');
      setDecision(null); setComentario('');
    } catch (e) { toast('error', (e as Error).message); } finally { setOcupado(false); }
  }

  async function vincular(solicitudId: string) {
    setOcupado(true);
    try {
      setDatos(await api<Detalle>(`/ips/atenciones/${id}/vincular`, { method: 'POST', json: { solicitudId } }));
      toast('exito', 'Atención vinculada. Revisa las diferencias y verifica la identidad.');
    } catch (e) { toast('error', (e as Error).message); } finally { setOcupado(false); }
  }

  return (
    <>
      <Link href={`/ips/${a.informe.id}`} className="btn btn-fantasma btn-sm mb-3"><ArrowLeft className="size-4" />Volver al informe</Link>
      <Encabezado kicker={`Verificación de identidad · fila ${a.filaExcel} · ${a.comprobante}`} titulo={<>¿Es la <span className="text-teal">misma persona</span>?</>}
        descripcion={<span className="flex flex-wrap items-center gap-2">Compara lo que registró Hesego con lo que reporta la IPS. Las diferencias se resaltan. <span className={ESTADO_ATENCION[a.estado].clase}>{ESTADO_ATENCION[a.estado].texto}</span></span>}>
        {pendiente && s && <button className="btn btn-primario" onClick={() => setDecision('CONFIRMAR')}><CheckCircle2 className="size-4" />Confirmar identidad</button>}
        {pendiente && <button className="btn btn-peligro" onClick={() => setDecision('RECHAZAR')}><XCircle className="size-4" />Rechazar</button>}
      </Encabezado>

      {a.verificadaEn && <div className="mb-5"><Aviso tipo={a.estado === 'VERIFICADO' ? 'exito' : 'error'} titulo={a.estado === 'VERIFICADO' ? 'Identidad verificada' : 'Atención rechazada'}>{fechaHora(a.verificadaEn)} · {a.verificacionObs}</Aviso></div>}

      <div className="grid gap-6 xl:grid-cols-[1.5fr_1fr]">
        <Tarjeta acento="teal" className="overflow-hidden">
          <div className="p-6 pb-2"><TituloTarjeta kicker="Lado a lado" titulo="Hesego frente a la IPS" /></div>
          <div className="overflow-x-auto">
            <table className="tabla">
              <thead><tr><th className="!static" /><th className="!static">Registro Hesego {s && <Link href={`/solicitudes/${s.id}`} className="ml-1 normal-case tracking-normal text-teal underline">#{s.consecutivo}</Link>}</th><th className="!static">Informe IPS</th></tr></thead>
              <tbody>
                <Fila etiqueta="Cédula" hesego={s?.cedula} ips={a.documento} />
                <Fila etiqueta="Nombre" hesego={s?.nombre} ips={a.nombre} />
                <Fila etiqueta="Tipo de examen" hesego={s?.tipoExamen.nombre} ips={a.tipoExamen} />
                <Fila etiqueta="Fecha" hesego={s ? `${fecha(s.fechaCita)} · ${hora(s.horaCita)}` : ''} ips={fecha(a.fecha)} comparar={false} />
                <Fila etiqueta="Ciudad" hesego={s?.ciudad.nombre} ips={a.ciudad} />
                <Fila etiqueta="Cargo" hesego={s?.cargo.nombre} ips={a.ocupacion} />
                <Fila etiqueta="Centro de costo" hesego={s ? s.sedeContrato.codigo : ''} ips={a.centroCosto} />
                <Fila etiqueta="Contrato" hesego={s ? s.sedeContrato.nombre : ''} ips={a.empresa} comparar={false} />
                <Fila etiqueta="Registró" hesego={s ? `${s.creadoPor.nombre} · ${fechaHora(s.createdAt)}` : ''} ips={a.informe.archivoNombre} comparar={false} />
              </tbody>
            </table>
          </div>
          <div className="p-6 pt-4">
            <div className="kicker mb-2">Exámenes</div>
            <table className="tabla">
              <thead><tr><th className="!static">Examen</th><th className="!static">Solicitado</th><th className="!static">Cobrado</th></tr></thead>
              <tbody>
                {todos.map((e) => {
                  const sol = examenesHesego.some((x) => norm(x) === norm(e));
                  const cob = Object.entries(a.examenes).find(([k]) => norm(k) === norm(e))?.[1];
                  return (
                    <tr key={e}>
                      <td>{e}</td>
                      <td>{sol ? <CheckCircle2 className="size-4 text-verde" /> : <span className="text-meta">—</span>}</td>
                      <td className={!sol && cob ? 'bg-[#fff4ec] font-semibold text-naranja-prof' : sol && !cob ? 'text-meta' : ''}>{cob ? pesos(cob) : '—'}</td>
                    </tr>
                  );
                })}
                <tr><td className="font-bold">Total facturado</td><td /><td className="font-bold">{pesos(a.total)}</td></tr>
              </tbody>
            </table>
          </div>
        </Tarjeta>

        <div className="flex flex-col gap-6">
          <Tarjeta acento="naranja" className="p-6">
            <TituloTarjeta kicker="Cruce" titulo="Alertas" />
            {!a.alertas.length ? <Aviso tipo="exito">Todo coincide.</Aviso> : (
              <ul className="flex flex-col gap-2.5">
                {a.alertas.map((x) => (
                  <li key={x.id} className={`rounded-xl border-l-[5px] bg-papel px-4 py-3 text-sm ${x.estado === 'RESUELTA' ? 'border-verde opacity-70' : x.severidad === 'ALTA' ? 'border-rojo' : x.severidad === 'MEDIA' ? 'border-naranja' : 'border-linea'}`}>
                    <div className="mb-1 flex gap-2"><span className={SEVERIDAD[x.severidad].clase}>{SEVERIDAD[x.severidad].texto}</span>{x.estado === 'RESUELTA' && <span className="chip chip-verde">Resuelta</span>}</div>
                    {x.mensaje}
                    {x.comentario && <div className="mt-1 text-xs text-meta">{x.comentario}</div>}
                  </li>
                ))}
              </ul>
            )}
          </Tarjeta>

          {!s && a.estado === 'NO_REGISTRADO' && (
            <Tarjeta acento="teal" className="p-6">
              <TituloTarjeta kicker="Sin registro" titulo="Vincular manualmente" />
              <p className="mb-3 text-sm text-sec">Si Hesego sí registró a esta persona, pero con otra cédula o un nombre distinto, vincula aquí el registro correcto. La atención quedará por verificar.</p>
              {!a.candidatas.length ? <p className="text-sm text-meta">No hay registros pendientes con la misma cédula o un nombre parecido.</p> : (
                <ul className="flex flex-col gap-2">
                  {a.candidatas.map((c) => (
                    <li key={c.id} className="flex items-center justify-between gap-3 rounded-xl border border-linea px-3 py-2.5 text-sm">
                      <div>
                        <div className="font-semibold">#{c.consecutivo} {c.nombre}</div>
                        <div className="text-xs text-meta">CC {c.cedula} · {c.tipoExamen.nombre} · {fecha(c.fechaCita)} · {c.ciudad.nombre} · {c.creadoPor.nombre} <span className={ESTADO_CRUCE[c.estadoCruce].clase}>{ESTADO_CRUCE[c.estadoCruce].texto}</span></div>
                      </div>
                      <button className="btn btn-secundario btn-sm" disabled={ocupado} onClick={() => vincular(c.id)}><Link2 className="size-4" />Vincular</button>
                    </li>
                  ))}
                </ul>
              )}
            </Tarjeta>
          )}
        </div>
      </div>

      <Modal abierto={!!decision} onCerrar={() => setDecision(null)} kicker={decision === 'CONFIRMAR' ? 'Confirmar identidad' : 'Rechazar atención'}
        titulo={decision === 'CONFIRMAR' ? 'Es la misma persona' : 'No corresponde'}>
        <p className="mb-4 text-sm text-sec">
          {decision === 'CONFIRMAR'
            ? 'Las alertas abiertas de esta atención quedarán resueltas con tu comentario, y el registro pasará a «Verificado» para registrar el resultado.'
            : 'La atención quedará rechazada (no reconocida por Hesego). Si estaba vinculada a un registro, ese registro vuelve a quedar pendiente.'}
        </p>
        <Campo etiqueta="Comentario" requerido ayuda="Queda en la auditoría">
          <textarea className="entrada min-h-24" value={comentario} onChange={(e) => setComentario(e.target.value)}
            placeholder={decision === 'CONFIRMAR' ? 'Por ejemplo: se validó con la copia de la cédula; la IPS omitió el segundo apellido' : 'Por ejemplo: la persona no fue enviada por Hesego; se objeta en la factura'} />
        </Campo>
        <div className="mt-5 flex justify-end gap-2">
          <button className="btn btn-secundario" onClick={() => setDecision(null)}>Cancelar</button>
          <button className={`btn ${decision === 'CONFIRMAR' ? 'btn-primario' : 'btn-peligro'}`} disabled={ocupado || comentario.trim().length < 5} onClick={enviar}>
            {ocupado && <Loader2 className="size-4 animate-spin" />}{decision === 'CONFIRMAR' ? 'Confirmar' : 'Rechazar'}
          </button>
        </div>
      </Modal>
    </>
  );
}
