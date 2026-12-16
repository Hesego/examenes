'use client';
import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { FileSpreadsheet, GitCompareArrows, Loader2, Upload } from 'lucide-react';
import { subir } from '@/lib/api';
import { useDatos } from '@/lib/usar';
import { fecha, fechaHora, pesos } from '@/lib/formato';
import { Aviso, Encabezado, Tarjeta, TituloTarjeta, Vacio, useToast } from '@/components/ui';

interface Informe { id: string; archivoNombre: string; createdAt: string; fechaDesde: string | null; fechaHasta: string | null; totalFilas: number; totalValor: number; resumen: { porEstado?: Record<string, number>; alertas?: number }; importadoPor: { nombre: string } }
interface ResultadoImport { informeId: string; filas: number; porEstado: Record<string, number>; alertas: number; examenesNuevos: string[]; advertencia: string | null }

export default function Ips() {
  const router = useRouter();
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { datos, recargar } = useDatos<Informe[]>('/ips/informes');

  async function importar(f: File | undefined) {
    if (!f) return;
    setOcupado(true); setError(null);
    try {
      const r = await subir<ResultadoImport>('/ips/informes', f);
      toast('exito', `Informe importado: ${r.filas} atenciones, ${r.alertas} alertas generadas.`);
      if (r.advertencia) toast('info', r.advertencia);
      if (r.examenesNuevos.length) toast('info', `Exámenes agregados al catálogo: ${r.examenesNuevos.join(', ')}`);
      void recargar();
      router.push(`/ips/${r.informeId}`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setOcupado(false);
      if (input.current) input.current.value = '';
    }
  }

  return (
    <>
      <Encabezado kicker="Cruce con la IPS" titulo={<>Informes <span className="text-teal">de atenciones</span></>}
        descripcion="Importa el consolidado que envía la IPS. La plataforma cruza cada atención por cédula con lo registrado por Hesego y genera alertas cuando algo no coincide.">
        <button className="btn btn-accion" onClick={() => input.current?.click()} disabled={ocupado}>
          {ocupado ? <Loader2 className="size-4 animate-spin" /> : <Upload className="size-4" />}{ocupado ? 'Cruzando…' : 'Importar informe'}
        </button>
        <input ref={input} type="file" accept=".xlsx" hidden onChange={(e) => void importar(e.target.files?.[0])} />
      </Encabezado>

      {error && <div className="mb-5"><Aviso tipo="error" titulo="No se pudo importar">{error}</Aviso></div>}

      <Tarjeta className="p-6">
        <TituloTarjeta kicker="Historial" titulo="Informes importados" />
        {!datos?.length ? (
          <Vacio titulo="Sin informes" icono={<GitCompareArrows className="size-8" />}>Importa el primer informe de atenciones de la IPS (hoja «Consolidado», encabezados en la fila 5).</Vacio>
        ) : (
          <div className="overflow-x-auto">
            <table className="tabla">
              <thead><tr><th>Importado</th><th>Archivo</th><th>Periodo</th><th>Atenciones</th><th>Valor</th><th>Resultado</th><th>Alertas</th></tr></thead>
              <tbody>
                {datos.map((i) => {
                  const e = i.resumen.porEstado ?? {};
                  return (
                    <tr key={i.id} className="clic" onClick={() => router.push(`/ips/${i.id}`)}>
                      <td className="whitespace-nowrap">{fechaHora(i.createdAt)}<div className="text-xs text-meta">{i.importadoPor.nombre}</div></td>
                      <td className="max-w-80"><span className="inline-flex items-start gap-1.5"><FileSpreadsheet className="mt-0.5 size-4 shrink-0 text-teal" />{i.archivoNombre}</span></td>
                      <td className="whitespace-nowrap text-sm">{fecha(i.fechaDesde)} – {fecha(i.fechaHasta)}</td>
                      <td className="cifra text-xl">{i.totalFilas}</td>
                      <td className="whitespace-nowrap font-semibold">{pesos(i.totalValor)}</td>
                      <td><div className="flex flex-wrap gap-1">
                        {e.CONCILIADO ? <span className="chip chip-verde">{e.CONCILIADO} ok</span> : null}
                        {e.CON_DIFERENCIAS ? <span className="chip chip-naranja">{e.CON_DIFERENCIAS} dif.</span> : null}
                        {e.NO_REGISTRADO ? <span className="chip chip-rojo">{e.NO_REGISTRADO} sin registro</span> : null}
                        {e.DUPLICADO ? <span className="chip chip-rojo">{e.DUPLICADO} dobles</span> : null}
                      </div></td>
                      <td className="cifra text-xl text-naranja-prof">{i.resumen.alertas ?? 0}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Tarjeta>
    </>
  );
}
