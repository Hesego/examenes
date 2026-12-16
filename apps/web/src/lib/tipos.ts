export type Rol = 'SUPER_ADMIN' | 'ADMIN' | 'USUARIO';
export interface Usuario { id: string; nombre: string; email: string; rol: Rol; debeCambiarPassword: boolean }

export interface ItemCatalogo { id: string; nombre: string; codigo?: string; activo: boolean }
export interface SedeIps { id: string; nombre: string; direccion: string; telefono: string | null; ciudadId: string; ciudad: ItemCatalogo; activo: boolean }
export interface Catalogos {
  sedesContrato: (ItemCatalogo & { codigo: string })[];
  cargos: ItemCatalogo[];
  ciudades: ItemCatalogo[];
  tiposExamen: ItemCatalogo[];
  examenes: ItemCatalogo[];
  sedesIps: SedeIps[];
}

export type EstadoCruce = 'PENDIENTE' | 'CONCILIADO' | 'CON_DIFERENCIAS' | 'VERIFICADO' | 'RECHAZADO' | 'NO_REPORTADO';
export type EstadoAtencion = 'CONCILIADO' | 'CON_DIFERENCIAS' | 'NO_REGISTRADO' | 'DUPLICADO' | 'VERIFICADO' | 'RECHAZADO';
export type Severidad = 'ALTA' | 'MEDIA' | 'BAJA';

export interface Solicitud {
  id: string; consecutivo: number; cedula: string; nombre: string; correo: string; celular: string;
  sedeContratoId: string; cargoId: string; tipoExamenId: string; ciudadId: string; sedeIpsId: string;
  sedeContrato: ItemCatalogo & { codigo: string }; cargo: ItemCatalogo; tipoExamen: ItemCatalogo; ciudad: ItemCatalogo; sedeIps: SedeIps;
  fechaCita: string; horaCita: string; indicaciones: string | null;
  examenes: { examenId: string; examen: ItemCatalogo }[];
  origen: 'FORMULARIO' | 'PLANTILLA';
  creadoPorId: string; creadoPor: { id: string; nombre: string; email: string };
  estadoCruce: EstadoCruce; cruzadaEn: string | null;
  aptitud: 'APTO' | 'NO_APTO' | 'APTO_CON_RESTRICCIONES' | null; contratado: boolean | null; fechaIngreso: string | null; resultadoObs: string | null; resultadoEn: string | null;
  correoEstado: 'PENDIENTE' | 'ENVIADO' | 'FALLIDO' | 'OMITIDO'; correoEnviadoEn: string | null; correoError: string | null;
  eliminado: boolean; eliminadoMotivo: string | null; eliminadoEn: string | null;
  createdAt: string; updatedAt: string;
}

export interface Alerta {
  id: string; tipo: string; severidad: Severidad; mensaje: string; estado: 'ABIERTA' | 'RESUELTA';
  comentario: string | null; resueltaEn: string | null; createdAt: string; detalle?: Record<string, unknown> | null;
  solicitudId: string | null; atencionId: string | null;
  solicitud?: { id: string; consecutivo: number; nombre: string; cedula: string; creadoPor: { nombre: string } } | null;
  atencion?: { id: string; nombre: string; documento: string; comprobante: string; estado: EstadoAtencion; informeId: string } | null;
}

export interface Atencion {
  id: string; informeId: string; filaExcel: number; documento: string; comprobante: string; fecha: string | null; empresa: string;
  centroCosto: string | null; ciudad: string; nombre: string; ocupacion: string | null; tipoExamen: string;
  examenes: Record<string, number>; total: number; estado: EstadoAtencion; solicitudId: string | null;
  verificacionObs: string | null; verificadaEn: string | null; alertas: Alerta[];
}

export interface Paginado<T> { total: number; pagina: number; tamano: number; items: T[] }
