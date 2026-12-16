'use client';
import { useState } from 'react';
import Link from 'next/link';
import { UserRoundCheck } from 'lucide-react';
import { qs } from '@/lib/api';
import { useDatos } from '@/lib/usar';
import type { Paginado, Solicitud } from '@/lib/tipos';
import { APTITUD, ESTADO_CRUCE, fecha } from '@/lib/formato';
import { FormularioResultado } from '@/components/resultado';
import { Aviso, Cargando, Encabezado, Paginacion, Tarjeta, Vacio, useToast } from '@/components/ui';

export default function Resultados() {
  const toast = useToast();
  const [vista, setVista] = useState<'pendiente' | 'registrado'>('pendiente');
  const [pagina, setPagina] = useState(1);
  const { datos, cargando, error, recargar } = useDatos<Paginado<Solicitud>>(`/solicitudes${qs({ resultado: vista, pagina, tamano: 20 })}`);

  return (
    <>
      <Encabezado kicker="Segundo paso del administrador" titulo={<>Resultados <span className="text-teal">y contratación</span></>}
        descripcion="Después del cruce, registra si la persona quedó apta y si fue contratada. Solo aparecen los registros conciliados o verificados con la IPS." />
      <div className="mb-4 flex gap-2">
        <button className={`chip ${vista === 'pendiente' ? 'chip-naranja' : ''}`} onClick={() => { setVista('pendiente'); setPagina(1); }}>Pendientes</button>
        <button className={`chip ${vista === 'registrado' ? 'chip-teal' : ''}`} onClick={() => { setVista('registrado'); setPagina(1); }}>Registrados</button>
      </div>
      {error && <Aviso tipo="error">{error}</Aviso>}
      {cargando && !datos ? <Cargando /> : !datos?.items.length ? (
        <Tarjeta><Vacio titulo={vista === 'pendiente' ? 'Nada pendiente' : 'Sin resultados registrados'} icono={<UserRoundCheck className="size-8" />}>
          {vista === 'pendiente' ? 'Cuando importes un informe de la IPS y se concilien registros, aparecerán aquí.' : 'Aún no se ha registrado ningún resultado.'}
        </Vacio></Tarjeta>
      ) : (
        <div className="flex flex-col gap-4">
          {datos.items.map((s) => (
            <Tarjeta key={s.id} className="p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <Link href={`/solicitudes/${s.id}`} className="font-semibold hover:text-teal">#{s.consecutivo} · {s.nombre}</Link>
                  <div className="text-sm text-sec">CC {s.cedula} · {s.tipoExamen.nombre} · {s.cargo.nombre} · cita {fecha(s.fechaCita)} · {s.sedeContrato.codigo}</div>
                </div>
                <div className="flex gap-2">
                  <span className={ESTADO_CRUCE[s.estadoCruce].clase}>{ESTADO_CRUCE[s.estadoCruce].texto}</span>
                  {s.aptitud && <span className="chip">{APTITUD[s.aptitud]}</span>}
                </div>
              </div>
              <FormularioResultado s={s} compacto onGuardado={() => { toast('exito', `Resultado de ${s.nombre} guardado`); void recargar(); }} />
            </Tarjeta>
          ))}
          <Tarjeta><Paginacion pagina={datos.pagina} total={datos.total} tamano={datos.tamano} onCambiar={setPagina} /></Tarjeta>
        </div>
      )}
    </>
  );
}
