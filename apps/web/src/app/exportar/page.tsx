'use client';
import { useState } from 'react';
import { Download, Loader2 } from 'lucide-react';
import { descargar, qs } from '@/lib/api';
import { Campo, Encabezado, Tarjeta, useToast } from '@/components/ui';

const EXPORTES = [
  { clave: 'solicitudes', titulo: 'Solicitudes', texto: 'Todas las personas registradas: datos de la cita, estado del cruce, valor IPS, resultado y contratación.', fechas: true },
  { clave: 'cruce', titulo: 'Cruce con la IPS', texto: 'Cada atención de los informes importados, con su estado, la solicitud vinculada y las alertas abiertas.', fechas: false },
  { clave: 'alertas', titulo: 'Alertas', texto: 'Todas las alertas generadas, su severidad, estado y la resolución registrada.', fechas: false },
  { clave: 'auditoria', titulo: 'Auditoría', texto: 'Registro completo de acciones de los usuarios (hasta 50.000 eventos).', fechas: true },
] as const;

export default function Exportar() {
  const toast = useToast();
  const [rango, setRango] = useState({ desde: '', hasta: '' });
  const [ocupado, setOcupado] = useState<string | null>(null);

  async function bajar(clave: string, fechas: boolean) {
    setOcupado(clave);
    try { await descargar(`/exportar/${clave}${fechas ? qs(rango) : ''}`, `${clave}.xlsx`); toast('exito', 'Exportación descargada (queda registrada en la auditoría)'); }
    catch (e) { toast('error', (e as Error).message); } finally { setOcupado(null); }
  }

  return (
    <>
      <Encabezado kicker="Administración" titulo={<>Exportar <span className="text-teal">datos</span></>} descripcion="Descarga la información en Excel. Cada exportación queda registrada en la auditoría con tu usuario." />
      <Tarjeta className="mb-6 p-5">
        <div className="grid max-w-xl gap-3 sm:grid-cols-2">
          <Campo etiqueta="Desde" ayuda="Aplica a solicitudes (fecha de cita) y auditoría"><input className="entrada" type="date" value={rango.desde} onChange={(e) => setRango({ ...rango, desde: e.target.value })} /></Campo>
          <Campo etiqueta="Hasta"><input className="entrada" type="date" value={rango.hasta} onChange={(e) => setRango({ ...rango, hasta: e.target.value })} /></Campo>
        </div>
      </Tarjeta>
      <div className="grid gap-5 md:grid-cols-2">
        {EXPORTES.map((x, i) => (
          <Tarjeta key={x.clave} acento={i % 2 ? 'naranja' : 'teal'} className="flex flex-col p-6">
            <div className="kicker">0{i + 1}</div>
            <h2 className="titular text-2xl">{x.titulo}</h2>
            <p className="mb-4 mt-2 flex-1 text-sm text-sec">{x.texto}</p>
            <button className="btn btn-primario self-start" onClick={() => bajar(x.clave, x.fechas)} disabled={!!ocupado}>
              {ocupado === x.clave ? <Loader2 className="size-4 animate-spin" /> : <Download className="size-4" />}Descargar Excel
            </button>
          </Tarjeta>
        ))}
      </div>
    </>
  );
}
