'use client';
import { useRef, useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, Download, FileSpreadsheet, Loader2, Upload, XCircle } from 'lucide-react';
import { ApiError, api, descargar, subir } from '@/lib/api';
import { useDatos } from '@/lib/usar';
import { fechaHora } from '@/lib/formato';
import { Aviso, Encabezado, Tarjeta, TituloTarjeta, useToast } from '@/components/ui';

interface FilaPrevia { fila: number; datos: Record<string, string>; examenes: string[]; errores: string[] }
interface Previa { id: string; archivoNombre: string; filasTotal: number; filasValidas: number; filasConError: number; filas: FilaPrevia[] }
interface Carga { id: string; archivoNombre: string; estado: string; filasTotal: number; filasValidas: number; filasConError: number; createdAt: string; usuario: { nombre: string } }

const ESTADO: Record<string, string> = { BORRADOR: 'chip', CONFIRMADA: 'chip chip-verde', DESCARTADA: 'chip chip-navy' };

export default function CargaMasiva() {
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [previa, setPrevia] = useState<Previa | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [vacia, setVacia] = useState(false);
  const [ocupado, setOcupado] = useState<'descarga' | 'subida' | 'confirmar' | null>(null);
  const [arrastrando, setArrastrando] = useState(false);
  const [resultado, setResultado] = useState<{ creadas: number; resultado: { fila: number; ok: boolean; error?: string }[] } | null>(null);
  const { datos: cargas, recargar } = useDatos<Carga[]>('/plantilla/cargas');

  async function bajar() {
    setOcupado('descarga');
    try { await descargar('/plantilla/descargar', 'PLANTILLA_EXAMENES_MEDICOS.xlsx'); } catch (e) { toast('error', (e as Error).message); } finally { setOcupado(null); }
  }

  async function procesar(archivo: File | undefined) {
    if (!archivo) return;
    setError(null); setVacia(false); setPrevia(null); setResultado(null);
    setOcupado('subida');
    try {
      setPrevia(await subir<Previa>('/plantilla/previsualizar', archivo));
    } catch (e) {
      const ae = e as ApiError;
      if (ae.code === 'PLANTILLA_VACIA') setVacia(true); else setError(ae.message);
    } finally {
      setOcupado(null);
      if (input.current) input.current.value = '';
      void recargar();
    }
  }

  async function confirmar() {
    if (!previa) return;
    setOcupado('confirmar');
    try {
      const r = await api<{ creadas: number; resultado: { fila: number; ok: boolean; error?: string }[] }>(`/plantilla/cargas/${previa.id}/confirmar`, { method: 'POST' });
      setResultado(r);
      setPrevia(null);
      toast('exito', `${r.creadas} registro${r.creadas === 1 ? '' : 's'} cargado${r.creadas === 1 ? '' : 's'}. Se están enviando los correos con los datos de la cita.`);
      void recargar();
    } catch (e) {
      toast('error', (e as Error).message);
    } finally {
      setOcupado(null);
    }
  }

  async function descartar() {
    if (!previa) return;
    await api(`/plantilla/cargas/${previa.id}/descartar`, { method: 'POST' }).catch(() => undefined);
    setPrevia(null);
    void recargar();
  }

  return (
    <>
      <Encabezado kicker="Registro" titulo={<>Carga <span className="text-teal">masiva</span></>}
        descripcion="Registra varias personas a la vez con la plantilla de Excel. Cada trabajador recibe un correo con los datos de su cita." />

      <div className="grid gap-6 lg:grid-cols-2">
        <Tarjeta acento="teal" className="p-6">
          <TituloTarjeta kicker="Paso 1" titulo="Descarga la plantilla" />
          <p className="mb-4 text-sm text-sec">La plantilla se genera con las listas desplegables vigentes (sedes-contrato, cargos, tipos de examen, sedes de la IPS y exámenes). Descárgala de nuevo si un administrador agregó opciones.</p>
          <button className="btn btn-primario" onClick={bajar} disabled={ocupado === 'descarga'}>
            {ocupado === 'descarga' ? <Loader2 className="size-4 animate-spin" /> : <Download className="size-4" />}Descargar plantilla
          </button>
        </Tarjeta>

        <Tarjeta acento="naranja" className="p-6">
          <TituloTarjeta kicker="Paso 2" titulo="Sube la plantilla diligenciada" />
          <div
            onDragOver={(e) => { e.preventDefault(); setArrastrando(true); }}
            onDragLeave={() => setArrastrando(false)}
            onDrop={(e) => { e.preventDefault(); setArrastrando(false); void procesar(e.dataTransfer.files[0]); }}
            onClick={() => input.current?.click()}
            className={`flex cursor-pointer flex-col items-center gap-2 rounded-2xl border-2 border-dashed px-6 py-8 text-center transition ${arrastrando ? 'border-teal bg-[#e9f6f8]' : 'border-linea hover:border-teal/60'}`}>
            {ocupado === 'subida' ? <Loader2 className="size-8 animate-spin text-teal" /> : <Upload className="size-8 text-teal" />}
            <div className="font-semibold">{ocupado === 'subida' ? 'Revisando el archivo…' : 'Arrastra el archivo aquí o haz clic para elegirlo'}</div>
            <div className="text-xs text-meta">Solo .xlsx · se muestra una vista previa antes de cargar</div>
          </div>
          <input ref={input} type="file" accept=".xlsx" hidden onChange={(e) => void procesar(e.target.files?.[0])} />
        </Tarjeta>
      </div>

      <div className="mt-6 flex flex-col gap-4">
        {vacia && <Aviso tipo="alerta" titulo="La plantilla no tiene registros">El archivo fue omitido. Diligencia al menos una fila desde la fila 3 y vuelve a subirlo.</Aviso>}
        {error && <Aviso tipo="error" titulo="No se pudo leer el archivo">{error}</Aviso>}
        {resultado && (
          <Aviso tipo="exito" titulo={`${resultado.creadas} registro${resultado.creadas === 1 ? '' : 's'} cargado${resultado.creadas === 1 ? '' : 's'}`}>
            Los correos con la información de la cita se están enviando. <Link href="/solicitudes" className="font-semibold text-teal underline">Ver registros</Link>
            {resultado.resultado.some((r) => !r.ok) && <ul className="mt-2 list-disc pl-5">{resultado.resultado.filter((r) => !r.ok).map((r) => <li key={r.fila}>Fila {r.fila}: {r.error}</li>)}</ul>}
          </Aviso>
        )}
      </div>

      {previa && (
        <Tarjeta acento="teal" className="mt-6 overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-4 p-6 pb-4">
            <div>
              <div className="kicker">Paso 3 · Vista previa</div>
              <h2 className="titular text-2xl">{previa.archivoNombre}</h2>
              <div className="mt-2 flex flex-wrap gap-2">
                <span className="chip">{previa.filasTotal} filas</span>
                <span className="chip chip-verde">{previa.filasValidas} listas para cargar</span>
                {previa.filasConError > 0 && <span className="chip chip-rojo">{previa.filasConError} con errores</span>}
              </div>
            </div>
            <div className="flex gap-2">
              <button className="btn btn-secundario" onClick={descartar}>Descartar</button>
              <button className="btn btn-accion" onClick={confirmar} disabled={!previa.filasValidas || ocupado === 'confirmar'}>
                {ocupado === 'confirmar' ? <Loader2 className="size-4 animate-spin" /> : <CheckCircle2 className="size-4" />}
                Cargar {previa.filasValidas} y enviar correos
              </button>
            </div>
          </div>
          {previa.filasConError > 0 && <div className="px-6 pb-4"><Aviso tipo="alerta">Las filas con errores no se cargarán. Corrígelas en el archivo y súbelo de nuevo, o carga ahora las válidas.</Aviso></div>}
          <div className="max-h-[560px] overflow-auto">
            <table className="tabla">
              <thead><tr><th>Fila</th><th>Estado</th><th>Trabajador</th><th>Contacto</th><th>Contrato / cargo</th><th>Cita</th><th>Exámenes</th></tr></thead>
              <tbody>
                {previa.filas.map((f) => (
                  <tr key={f.fila} className={f.errores.length ? 'bg-[#fdf3f2]' : ''}>
                    <td className="font-bold">{f.fila}</td>
                    <td className="min-w-56">
                      {f.errores.length ? (
                        <div className="flex gap-1.5 text-rojo"><XCircle className="mt-0.5 size-4 shrink-0" /><ul className="text-xs">{f.errores.map((e) => <li key={e}>{e}</li>)}</ul></div>
                      ) : <span className="chip chip-verde">Lista</span>}
                    </td>
                    <td><div className="font-semibold">{f.datos.nombre || '—'}</div><div className="text-xs text-meta">CC {f.datos.cedula || '—'}</div></td>
                    <td className="text-xs">{f.datos.correo}<br />{f.datos.celular}</td>
                    <td className="max-w-56 text-xs">{f.datos.sedeContrato}<br /><span className="text-meta">{f.datos.cargo} · {f.datos.tipoExamen}</span></td>
                    <td className="text-xs">{f.datos.fechaCita} {f.datos.horaCita}<br /><span className="text-meta">{f.datos.sedeIps}</span></td>
                    <td className="max-w-64 text-xs">{f.examenes.join(', ') || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Tarjeta>
      )}

      <Tarjeta className="mt-6 p-6">
        <TituloTarjeta kicker="Historial" titulo="Cargas anteriores" />
        {!cargas?.length ? <p className="text-sm text-meta">Aún no hay cargas.</p> : (
          <div className="overflow-x-auto">
            <table className="tabla">
              <thead><tr><th>Fecha</th><th>Archivo</th><th>Usuario</th><th>Filas</th><th>Cargadas</th><th>Estado</th></tr></thead>
              <tbody>
                {cargas.map((c) => (
                  <tr key={c.id}>
                    <td className="whitespace-nowrap">{fechaHora(c.createdAt)}</td>
                    <td><span className="inline-flex items-center gap-1.5"><FileSpreadsheet className="size-4 text-teal" />{c.archivoNombre}</span></td>
                    <td>{c.usuario.nombre}</td>
                    <td>{c.filasTotal}</td>
                    <td>{c.estado === 'CONFIRMADA' ? c.filasValidas : '—'}</td>
                    <td><span className={ESTADO[c.estado]}>{c.estado.toLowerCase()}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Tarjeta>
    </>
  );
}
