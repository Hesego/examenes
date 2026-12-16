'use client';
import Link from 'next/link';
import { AlertTriangle, ArrowRight, CalendarClock, Database, FileUp, Stethoscope } from 'lucide-react';
import { useDatos } from '@/lib/usar';
import { useSesion } from '@/lib/sesion';
import { ESTADO_CRUCE, fecha, fechaHora, hora, pesos } from '@/lib/formato';
import { Aviso, Cargando, Cifra, Encabezado, Tarjeta, TituloTarjeta, Vacio } from '@/components/ui';

interface Resumen {
  porEstado: Record<string, number>;
  total: number;
  proximas: { id: string; consecutivo: number; nombre: string; cedula: string; fechaCita: string; horaCita: string; tipoExamen: { nombre: string }; sedeIps: { nombre: string }; ciudad: { nombre: string } }[];
  alertas: Record<string, number>;
  pendientesResultado: number;
  catalogos: Record<string, number> | null;
  ultimoInforme: { id: string; archivoNombre: string; createdAt: string; totalFilas: number; totalValor: number } | null;
}

const NOMBRE_CAT: Record<string, string> = { sedesContrato: 'sedes-contrato', cargos: 'cargos', tiposExamen: 'tipos de examen', examenes: 'exámenes', sedesIps: 'sedes de la IPS' };

export default function Inicio() {
  const { usuario, esAdmin } = useSesion();
  const { datos, cargando, error } = useDatos<Resumen>('/dashboard');
  if (cargando && !datos) return <Cargando />;
  if (error || !datos) return <Aviso tipo="error">{error ?? 'No se pudo cargar el resumen'}</Aviso>;

  const alertasAbiertas = Object.values(datos.alertas).reduce((a, b) => a + b, 0);
  const faltan = datos.catalogos ? Object.entries(datos.catalogos).filter(([, n]) => n === 0).map(([k]) => NOMBRE_CAT[k]) : [];
  const porCruzar = (datos.porEstado.PENDIENTE ?? 0);
  const conciliadas = (datos.porEstado.CONCILIADO ?? 0) + (datos.porEstado.VERIFICADO ?? 0);

  return (
    <>
      <Encabezado kicker={esAdmin ? 'Panel general' : 'Mis registros'} titulo={<>Hola, <span className="text-teal">{usuario?.nombre.split(' ')[0]}</span></>}
        descripcion={esAdmin ? 'Así va el registro de exámenes médicos y el cruce con la IPS.' : 'Así van las personas que has enviado a exámenes médicos.'}>
        <Link href="/carga-masiva" className="btn btn-secundario"><FileUp className="size-4" />Carga masiva</Link>
        <Link href="/solicitudes/nueva" className="btn btn-accion"><Stethoscope className="size-4" />Registrar envío</Link>
      </Encabezado>

      {faltan.length > 0 && (
        <div className="mb-6">
          <Aviso tipo="alerta" titulo="Faltan catálogos por configurar">
            Para poder registrar envíos, cree al menos un registro en: {faltan.join(', ')}.{' '}
            <Link href="/catalogos" className="font-semibold text-teal underline">Ir a catálogos</Link>
          </Aviso>
        </div>
      )}

      <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-4">
        <Tarjeta acento="teal" className="p-6"><Cifra valor={datos.total} etiqueta="Personas registradas" /></Tarjeta>
        <Tarjeta acento="naranja" className="p-6"><Cifra valor={porCruzar} etiqueta="Pendientes de la IPS" color="naranja" /></Tarjeta>
        <Tarjeta acento="teal" className="p-6"><Cifra valor={conciliadas} etiqueta="Conciliadas o verificadas" color="verde" /></Tarjeta>
        <Link href="/alertas" className="block">
          <Tarjeta acento="naranja" className="h-full p-6 transition hover:shadow-lg">
            <Cifra valor={alertasAbiertas} etiqueta="Alertas abiertas" color={alertasAbiertas ? 'rojo' : 'verde'} />
            {alertasAbiertas > 0 && <div className="mt-3 flex gap-2">{(['ALTA', 'MEDIA', 'BAJA'] as const).filter((s) => datos.alertas[s]).map((s) => <span key={s} className={`chip ${s === 'ALTA' ? 'chip-rojo' : s === 'MEDIA' ? 'chip-naranja' : ''}`}>{datos.alertas[s]} {s.toLowerCase()}</span>)}</div>}
          </Tarjeta>
        </Link>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1.6fr_1fr]">
        <Tarjeta className="p-6">
          <TituloTarjeta kicker="Agenda" titulo="Próximas citas">
            <Link href="/solicitudes" className="btn btn-fantasma btn-sm">Ver todas<ArrowRight className="size-4" /></Link>
          </TituloTarjeta>
          {datos.proximas.length === 0 ? (
            <Vacio titulo="Sin citas próximas" icono={<CalendarClock className="size-8" />}>Las personas que registres con cita desde hoy aparecerán aquí.</Vacio>
          ) : (
            <ul className="divide-y divide-linea">
              {datos.proximas.map((p) => (
                <li key={p.id}>
                  <Link href={`/solicitudes/${p.id}`} className="flex items-center gap-4 py-3 hover:bg-papel/60">
                    <div className="w-20 shrink-0 text-center">
                      <div className="cifra text-2xl text-teal">{fecha(p.fechaCita).split(' ').slice(0, 2).join(' ')}</div>
                      <div className="etiqueta">{hora(p.horaCita)}</div>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-semibold">{p.nombre}</div>
                      <div className="truncate text-sm text-sec">CC {p.cedula} · {p.tipoExamen.nombre} · {p.sedeIps.nombre}, {p.ciudad.nombre}</div>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Tarjeta>

        <div className="flex flex-col gap-6">
          <Tarjeta className="p-6">
            <TituloTarjeta kicker="Cruce" titulo="Estado de los registros" />
            <ul className="flex flex-col gap-2.5">
              {Object.entries(ESTADO_CRUCE).map(([k, v]) => (
                <li key={k} className="flex items-center justify-between gap-3">
                  <Link href={`/solicitudes?estado=${k}`} className={v.clase} title={v.ayuda}>{v.texto}</Link>
                  <span className="cifra text-2xl">{datos.porEstado[k] ?? 0}</span>
                </li>
              ))}
            </ul>
          </Tarjeta>
          {esAdmin && (
            <Tarjeta className="p-6">
              <TituloTarjeta kicker="Administración" titulo="Pendientes" />
              <div className="flex flex-col gap-3 text-sm">
                <Link href="/resultados" className="flex items-center justify-between rounded-xl border border-linea px-4 py-3 hover:border-teal">
                  <span>Resultados por registrar (apto, contratado)</span><span className="cifra text-2xl text-naranja-prof">{datos.pendientesResultado}</span>
                </Link>
                {datos.ultimoInforme ? (
                  <Link href={`/ips/${datos.ultimoInforme.id}`} className="rounded-xl border border-linea px-4 py-3 hover:border-teal">
                    <div className="etiqueta">Último informe IPS</div>
                    <div className="truncate font-semibold">{datos.ultimoInforme.archivoNombre}</div>
                    <div className="text-meta">{fechaHora(datos.ultimoInforme.createdAt)} · {datos.ultimoInforme.totalFilas} atenciones · {pesos(datos.ultimoInforme.totalValor)}</div>
                  </Link>
                ) : (
                  <Link href="/ips" className="flex items-center gap-2 rounded-xl border border-dashed border-linea px-4 py-3 text-sec hover:border-teal"><AlertTriangle className="size-4 text-naranja-prof" />Aún no se ha importado ningún informe de la IPS</Link>
                )}
                {datos.catalogos && <Link href="/catalogos" className="flex items-center gap-2 text-teal"><Database className="size-4" />Administrar catálogos</Link>}
              </div>
            </Tarjeta>
          )}
        </div>
      </div>
    </>
  );
}
