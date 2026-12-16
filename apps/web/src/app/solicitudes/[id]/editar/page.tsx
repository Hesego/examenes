'use client';
import { use } from 'react';
import { useRouter } from 'next/navigation';
import { useDatos } from '@/lib/usar';
import type { Solicitud } from '@/lib/tipos';
import { desdeSolicitud, FormularioSolicitud } from '@/components/formulario-solicitud';
import { Aviso, Cargando, Encabezado, useToast } from '@/components/ui';

export default function Editar({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const toast = useToast();
  const { datos, error } = useDatos<Solicitud>(`/solicitudes/${id}`);
  if (error) return <Aviso tipo="error">{error}</Aviso>;
  if (!datos) return <Cargando />;
  return (
    <>
      <Encabezado kicker={`Solicitud #${datos.consecutivo}`} titulo={<>Editar <span className="text-teal">registro</span></>}
        descripcion="Si cambias el correo o los datos de la cita, el trabajador recibe de nuevo el correo con la información actualizada." />
      <FormularioSolicitud inicial={desdeSolicitud(datos)} idEdicion={id} onGuardado={() => { toast('exito', 'Cambios guardados'); router.push(`/solicitudes/${id}`); }} />
    </>
  );
}
