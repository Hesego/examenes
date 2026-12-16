import { esCelularValido, esCorreoValido, limpiarCedula, limpiarCelular } from '../common/texto';
import { diasEntre, hoyColombia, parsearFecha, parsearHora } from '../common/fechas';

/** Datos crudos de una solicitud, vengan del formulario o de una fila de la plantilla. */
export interface EntradaSolicitud {
  cedula: unknown;
  nombre: unknown;
  correo: unknown;
  celular: unknown;
  sedeContratoId: string | null;
  cargoId: string | null;
  tipoExamenId: string | null;
  sedeIpsId: string | null;
  fechaCita: unknown;
  horaCita: unknown;
  indicaciones?: unknown;
  examenIds: string[];
}

export interface SolicitudValida {
  cedula: string;
  nombre: string;
  correo: string;
  celular: string;
  sedeContratoId: string;
  cargoId: string;
  tipoExamenId: string;
  sedeIpsId: string;
  ciudadId: string;
  fechaCita: Date;
  horaCita: string;
  indicaciones: string | null;
  examenIds: string[];
}

export interface CatalogosActivos {
  sedesContrato: Set<string>;
  cargos: Set<string>;
  tiposExamen: Set<string>;
  examenes: Set<string>;
  /** sedeIpsId → ciudadId */
  sedesIps: Map<string, string>;
}

export function validarSolicitud(e: EntradaSolicitud, cat: CatalogosActivos): { valor?: SolicitudValida; errores: string[] } {
  const errores: string[] = [];
  const cedula = limpiarCedula(e.cedula);
  if (!/^\d{5,12}$/.test(cedula)) errores.push('Cédula inválida (solo números, entre 5 y 12 dígitos)');

  const nombre = String(e.nombre ?? '').trim().replace(/\s+/g, ' ').toUpperCase();
  if (nombre.split(' ').filter(Boolean).length < 2) errores.push('Ingrese nombres y apellidos completos');

  const correo = String(e.correo ?? '').trim().toLowerCase();
  if (!esCorreoValido(correo)) errores.push('Correo del trabajador inválido');

  const celular = limpiarCelular(e.celular);
  if (!esCelularValido(celular)) errores.push('Celular inválido (10 dígitos, empieza por 3)');

  if (!e.sedeContratoId || !cat.sedesContrato.has(e.sedeContratoId)) errores.push('Sede-contrato no válida o inactiva');
  if (!e.cargoId || !cat.cargos.has(e.cargoId)) errores.push('Cargo no válido o inactivo');
  if (!e.tipoExamenId || !cat.tiposExamen.has(e.tipoExamenId)) errores.push('Tipo de examen no válido o inactivo');
  const ciudadId = e.sedeIpsId ? cat.sedesIps.get(e.sedeIpsId) : undefined;
  if (!ciudadId) errores.push('Sede de la IPS no válida o inactiva');

  const fechaCita = parsearFecha(e.fechaCita);
  if (!fechaCita) errores.push('Fecha de la cita inválida');
  else {
    const d = diasEntre(hoyColombia(), fechaCita);
    if (d < -90) errores.push('La fecha de la cita tiene más de 90 días en el pasado');
    if (d > 180) errores.push('La fecha de la cita está a más de 180 días');
  }
  const horaCita = parsearHora(e.horaCita);
  if (!horaCita) errores.push('Hora de la cita inválida (use HH:MM, por ejemplo 07:30)');

  const examenIds = [...new Set(e.examenIds)];
  if (!examenIds.length) errores.push('Seleccione al menos un examen');
  const invalidos = examenIds.filter((id) => !cat.examenes.has(id));
  if (invalidos.length) errores.push('Hay exámenes no válidos o inactivos');

  const indicaciones = String(e.indicaciones ?? '').trim() || null;
  if (indicaciones && indicaciones.length > 1000) errores.push('Las indicaciones superan 1000 caracteres');

  if (errores.length) return { errores };
  return {
    errores,
    valor: {
      cedula, nombre, correo, celular,
      sedeContratoId: e.sedeContratoId!, cargoId: e.cargoId!, tipoExamenId: e.tipoExamenId!,
      sedeIpsId: e.sedeIpsId!, ciudadId: ciudadId!, fechaCita: fechaCita!, horaCita: horaCita!,
      indicaciones, examenIds,
    },
  };
}
