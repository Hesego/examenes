'use client';
import { useState } from 'react';
import { Loader2, Save } from 'lucide-react';
import { api } from '@/lib/api';
import { isoDia } from '@/lib/formato';
import type { Solicitud } from '@/lib/tipos';
import { Aviso, Campo } from './ui';

/** Segundo paso del admin: aptitud, contratación y fecha de ingreso. */
export function FormularioResultado({ s, onGuardado, compacto }: { s: Solicitud; onGuardado: (s: Solicitud) => void; compacto?: boolean }) {
  const [aptitud, setAptitud] = useState(s.aptitud ?? '');
  const [contratado, setContratado] = useState(s.contratado === null ? '' : s.contratado ? 'SI' : 'NO');
  const [fechaIngreso, setFechaIngreso] = useState(isoDia(s.fechaIngreso));
  const [obs, setObs] = useState(s.resultadoObs ?? '');
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setEnviando(true);
    try {
      const r = await api<Solicitud>(`/solicitudes/${s.id}/resultado`, {
        method: 'PATCH',
        json: { aptitud: aptitud || null, contratado: contratado === '' ? null : contratado === 'SI', fechaIngreso: contratado === 'SI' ? fechaIngreso : null, observaciones: obs },
      });
      onGuardado(r);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form onSubmit={guardar} className={`grid gap-3 ${compacto ? 'md:grid-cols-[1fr_1fr_1fr_2fr_auto] md:items-end' : ''}`}>
      <Campo etiqueta="Resultado">
        <select className="entrada" value={aptitud} onChange={(e) => { setAptitud(e.target.value); if (e.target.value === 'NO_APTO') setContratado('NO'); }}>
          <option value="">Sin definir</option>
          <option value="APTO">Apto</option>
          <option value="APTO_CON_RESTRICCIONES">Apto con restricciones</option>
          <option value="NO_APTO">No apto</option>
        </select>
      </Campo>
      <Campo etiqueta="¿Contratado?">
        <select className="entrada" value={contratado} onChange={(e) => setContratado(e.target.value)}>
          <option value="">Sin definir</option>
          <option value="SI" disabled={aptitud === 'NO_APTO'}>Sí</option>
          <option value="NO">No</option>
        </select>
      </Campo>
      <Campo etiqueta="Fecha de ingreso">
        <input className="entrada" type="date" disabled={contratado !== 'SI'} required={contratado === 'SI'} value={fechaIngreso} onChange={(e) => setFechaIngreso(e.target.value)} />
      </Campo>
      <Campo etiqueta="Observaciones">
        <input className="entrada" value={obs} maxLength={500} onChange={(e) => setObs(e.target.value)} />
      </Campo>
      <button className="btn btn-primario" disabled={enviando}>{enviando ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}Guardar</button>
      {error && <div className={compacto ? 'md:col-span-5' : ''}><Aviso tipo="error">{error}</Aviso></div>}
    </form>
  );
}
