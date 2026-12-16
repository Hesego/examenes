'use client';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Loader2, MapPin, Save } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { useDatos } from '@/lib/usar';
import type { Catalogos, Solicitud } from '@/lib/tipos';
import { isoDia } from '@/lib/formato';
import { Aviso, Campo, Cargando, Tarjeta, TituloTarjeta } from './ui';

export interface ValoresSolicitud {
  cedula: string; nombre: string; correo: string; celular: string;
  sedeContratoId: string; cargoId: string; tipoExamenId: string; sedeIpsId: string;
  fechaCita: string; horaCita: string; indicaciones: string; examenIds: string[];
}

export const desdeSolicitud = (s: Solicitud): ValoresSolicitud => ({
  cedula: s.cedula, nombre: s.nombre, correo: s.correo, celular: s.celular,
  sedeContratoId: s.sedeContratoId, cargoId: s.cargoId, tipoExamenId: s.tipoExamenId, sedeIpsId: s.sedeIpsId,
  fechaCita: isoDia(s.fechaCita), horaCita: s.horaCita, indicaciones: s.indicaciones ?? '',
  examenIds: s.examenes.map((e) => e.examenId),
});

const VACIO: ValoresSolicitud = {
  cedula: '', nombre: '', correo: '', celular: '', sedeContratoId: '', cargoId: '', tipoExamenId: '', sedeIpsId: '',
  fechaCita: '', horaCita: '', indicaciones: '', examenIds: [],
};

export function FormularioSolicitud({ inicial, idEdicion, onGuardado }: { inicial?: ValoresSolicitud; idEdicion?: string; onGuardado: (s: Solicitud) => void }) {
  const { datos: cat, cargando } = useDatos<Catalogos>('/catalogos');
  const [v, setV] = useState<ValoresSolicitud>(inicial ?? VACIO);
  const [errores, setErrores] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const set = <K extends keyof ValoresSolicitud>(k: K, val: ValoresSolicitud[K]) => setV((x) => ({ ...x, [k]: val }));

  const sede = useMemo(() => cat?.sedesIps.find((s) => s.id === v.sedeIpsId), [cat, v.sedeIpsId]);
  const faltan = cat ? (['sedesContrato', 'cargos', 'tiposExamen', 'examenes', 'sedesIps'] as const).filter((k) => !cat[k].length) : [];

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setError(null); setErrores([]);
    setEnviando(true);
    try {
      const s = await api<Solicitud>(idEdicion ? `/solicitudes/${idEdicion}` : '/solicitudes', { method: idEdicion ? 'PUT' : 'POST', json: v });
      onGuardado(s);
    } catch (err) {
      const ae = err as ApiError;
      if (ae.errores?.length) setErrores(ae.errores); else setError(ae.message);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setEnviando(false);
    }
  }

  if (cargando && !cat) return <Cargando />;
  if (!cat) return <Aviso tipo="error">No se pudieron cargar los catálogos</Aviso>;

  return (
    <form onSubmit={guardar} className="flex flex-col gap-6">
      {faltan.length > 0 && (
        <Aviso tipo="alerta" titulo="Faltan catálogos">
          Un administrador debe crear primero: {faltan.map((k) => ({ sedesContrato: 'sedes-contrato', cargos: 'cargos', tiposExamen: 'tipos de examen', examenes: 'exámenes', sedesIps: 'sedes de la IPS' })[k]).join(', ')}.
        </Aviso>
      )}
      {(error || errores.length > 0) && (
        <Aviso tipo="error" titulo="Revise la información">
          {error}
          {errores.length > 0 && <ul className="mt-1 list-disc pl-5">{errores.map((x) => <li key={x}>{x}</li>)}</ul>}
        </Aviso>
      )}

      <Tarjeta acento="teal" className="p-6">
        <TituloTarjeta kicker="01 · Trabajador" titulo="¿A quién envías a exámenes?" />
        <div className="grid gap-4 md:grid-cols-2">
          <Campo etiqueta="Cédula" requerido ayuda="Solo números">
            <input className="entrada" inputMode="numeric" required value={v.cedula} onChange={(e) => set('cedula', e.target.value.replace(/\D/g, ''))} maxLength={12} />
          </Campo>
          <Campo etiqueta="Nombre completo" requerido ayuda="Nombres y apellidos como en la cédula">
            <input className="entrada uppercase" required value={v.nombre} onChange={(e) => set('nombre', e.target.value)} />
          </Campo>
          <Campo etiqueta="Correo del trabajador" requerido ayuda="Aquí le llegan los datos de la cita">
            <input className="entrada" type="email" required value={v.correo} onChange={(e) => set('correo', e.target.value)} />
          </Campo>
          <Campo etiqueta="Celular (WhatsApp)" requerido ayuda="10 dígitos, empieza por 3">
            <input className="entrada" inputMode="tel" required value={v.celular} onChange={(e) => set('celular', e.target.value.replace(/[^\d+ ]/g, ''))} maxLength={16} />
          </Campo>
        </div>
      </Tarjeta>

      <Tarjeta acento="teal" className="p-6">
        <TituloTarjeta kicker="02 · Cargo y contrato" titulo="Datos laborales" />
        <div className="grid gap-4 md:grid-cols-3">
          <Campo etiqueta="Sede-contrato" requerido>
            <select className="entrada" required value={v.sedeContratoId} onChange={(e) => set('sedeContratoId', e.target.value)}>
              <option value="">Seleccione…</option>
              {cat.sedesContrato.map((s) => <option key={s.id} value={s.id}>{s.codigo} - {s.nombre}</option>)}
            </select>
          </Campo>
          <Campo etiqueta="Cargo" requerido>
            <select className="entrada" required value={v.cargoId} onChange={(e) => set('cargoId', e.target.value)}>
              <option value="">Seleccione…</option>
              {cat.cargos.map((s) => <option key={s.id} value={s.id}>{s.nombre}</option>)}
            </select>
          </Campo>
          <Campo etiqueta="Tipo de examen" requerido>
            <select className="entrada" required value={v.tipoExamenId} onChange={(e) => set('tipoExamenId', e.target.value)}>
              <option value="">Seleccione…</option>
              {cat.tiposExamen.map((s) => <option key={s.id} value={s.id}>{s.nombre}</option>)}
            </select>
          </Campo>
        </div>
      </Tarjeta>

      <Tarjeta acento="naranja" className="p-6">
        <TituloTarjeta kicker="03 · Cita" titulo="¿Dónde y cuándo?" />
        <div className="grid gap-4 md:grid-cols-[2fr_1fr_1fr]">
          <Campo etiqueta="Sede de la IPS" requerido>
            <select className="entrada" required value={v.sedeIpsId} onChange={(e) => set('sedeIpsId', e.target.value)}>
              <option value="">Seleccione…</option>
              {cat.sedesIps.map((s) => <option key={s.id} value={s.id}>{s.nombre} · {s.ciudad.nombre}</option>)}
            </select>
          </Campo>
          <Campo etiqueta="Fecha de la cita" requerido>
            <input className="entrada" type="date" required value={v.fechaCita} onChange={(e) => set('fechaCita', e.target.value)} />
          </Campo>
          <Campo etiqueta="Hora" requerido>
            <input className="entrada" type="time" required value={v.horaCita} onChange={(e) => set('horaCita', e.target.value)} />
          </Campo>
        </div>
        {sede && (
          <div className="mt-3 flex items-start gap-2 rounded-xl bg-papel px-4 py-3 text-sm text-sec">
            <MapPin className="mt-0.5 size-4 shrink-0 text-teal" />
            <span><strong className="text-tinta">{sede.nombre}</strong> · {sede.direccion}, {sede.ciudad.nombre}{sede.telefono ? ` · Tel. ${sede.telefono}` : ''}</span>
          </div>
        )}
        <Campo etiqueta="Indicaciones para el trabajador" className="mt-4" ayuda="Por ejemplo: venir en ayunas de 8 horas, traer gafas o audífonos">
          <textarea className="entrada min-h-20" maxLength={1000} value={v.indicaciones} onChange={(e) => set('indicaciones', e.target.value)} />
        </Campo>
      </Tarjeta>

      <Tarjeta acento="teal" className="p-6">
        <TituloTarjeta kicker="04 · Exámenes" titulo="¿Qué exámenes debe hacerse?">
          <span className="chip">{v.examenIds.length} seleccionado{v.examenIds.length === 1 ? '' : 's'}</span>
        </TituloTarjeta>
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {cat.examenes.map((ex) => {
            const on = v.examenIds.includes(ex.id);
            return (
              <label key={ex.id} className={`flex cursor-pointer items-center gap-3 rounded-xl border-[1.5px] px-3.5 py-2.5 text-sm transition ${on ? 'border-teal bg-[#e9f6f8] font-semibold' : 'border-linea hover:border-teal/60'}`}>
                <input type="checkbox" className="size-4 accent-[var(--color-teal)]" checked={on}
                  onChange={() => set('examenIds', on ? v.examenIds.filter((x) => x !== ex.id) : [...v.examenIds, ex.id])} />
                {ex.nombre}
              </label>
            );
          })}
        </div>
      </Tarjeta>

      <div className="flex flex-wrap items-center justify-end gap-3">
        <Link href={idEdicion ? `/solicitudes/${idEdicion}` : '/solicitudes'} className="btn btn-secundario">Cancelar</Link>
        <button className="btn btn-accion px-6" disabled={enviando || faltan.length > 0}>
          {enviando ? <Loader2 className="size-5 animate-spin" /> : <Save className="size-5" />}
          {idEdicion ? 'Guardar cambios' : 'Registrar y enviar correo'}
        </button>
      </div>
    </form>
  );
}
