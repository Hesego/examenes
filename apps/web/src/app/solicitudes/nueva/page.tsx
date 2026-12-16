'use client';
import { useRouter } from 'next/navigation';
import { FormularioSolicitud } from '@/components/formulario-solicitud';
import { Encabezado, useToast } from '@/components/ui';

export default function Nueva() {
  const router = useRouter();
  const toast = useToast();
  return (
    <>
      <Encabezado kicker="Registro" titulo={<>Registrar <span className="text-teal">envío a exámenes</span></>}
        descripcion="Al guardar, el trabajador recibe un correo con la fecha, hora, lugar e indicaciones de su cita." />
      <FormularioSolicitud onGuardado={(s) => { toast('exito', `Solicitud #${s.consecutivo} registrada. Se está enviando el correo a ${s.correo}.`); router.push(`/solicitudes/${s.id}`); }} />
    </>
  );
}
