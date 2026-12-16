import type { Severidad, TipoAlerta } from '@prisma/client';
import { compararNombres, iguales, normalizar } from '../common/texto';
import { diasEntre, fechaISO } from '../common/fechas';
import type { FilaIps } from './parser';

/** Vista mínima de una solicitud para el cruce. */
export interface SolicitudCruce {
  id: string;
  consecutivo: number;
  cedula: string;
  nombre: string;
  tipoExamen: string;
  ciudad: string;
  cargo: string;
  centroCosto: string;
  sedeContrato: string;
  examenes: string[];
  fechaCita: Date;
}

export interface AlertaPropuesta {
  tipo: TipoAlerta;
  severidad: Severidad;
  mensaje: string;
  detalle?: Record<string, unknown>;
}

const fmt = (n: number) => `$${n.toLocaleString('es-CO')}`;

/**
 * Escoge la solicitud que corresponde a una atención de la IPS:
 * misma cédula, preferiblemente el mismo tipo de examen y la fecha de cita más cercana dentro de la ventana.
 */
export function elegirSolicitud(a: Pick<FilaIps, 'tipoExamen' | 'fecha'>, candidatas: SolicitudCruce[], ventanaDias: number): SolicitudCruce | null {
  if (!candidatas.length) return null;
  const distancia = (s: SolicitudCruce) => (a.fecha ? Math.abs(diasEntre(s.fechaCita, a.fecha)) : 0);
  const enVentana = candidatas.filter((s) => distancia(s) <= ventanaDias);
  const pool = enVentana.length ? enVentana : candidatas;
  const ordenar = (xs: SolicitudCruce[]) => [...xs].sort((x, y) => distancia(x) - distancia(y) || x.consecutivo - y.consecutivo);
  const mismoTipo = pool.filter((s) => iguales(s.tipoExamen, a.tipoExamen));
  return ordenar(mismoTipo.length ? mismoTipo : pool)[0];
}

/** Compara la atención de la IPS con lo registrado por Hesego y devuelve las alertas. */
export function compararAtencion(
  a: FilaIps,
  s: SolicitudCruce,
  opciones: { ventanaDias: number; tarifas: Map<string, number> },
): AlertaPropuesta[] {
  const alertas: AlertaPropuesta[] = [];

  const n = compararNombres(a.nombre, s.nombre);
  if (!n.coincide) {
    alertas.push({
      tipo: 'NOMBRE_DIFERENTE', severidad: 'ALTA',
      mensaje: `El nombre no coincide: Hesego registró "${s.nombre}" y la IPS atendió a "${a.nombre}" (similitud ${Math.round(n.similitud * 100)} %)`,
      detalle: { hesego: s.nombre, ips: a.nombre, similitud: n.similitud },
    });
  }

  if (!iguales(a.tipoExamen, s.tipoExamen)) {
    alertas.push({
      tipo: 'TIPO_DIFERENTE', severidad: 'ALTA',
      mensaje: `Tipo de examen distinto: Hesego solicitó "${s.tipoExamen}" y la IPS reporta "${a.tipoExamen}"`,
      detalle: { hesego: s.tipoExamen, ips: a.tipoExamen },
    });
  }

  if (a.fecha) {
    const d = diasEntre(s.fechaCita, a.fecha);
    if (Math.abs(d) > opciones.ventanaDias) {
      alertas.push({
        tipo: 'FECHA_DIFERENTE', severidad: 'MEDIA',
        mensaje: `La atención (${fechaISO(a.fecha)}) está a ${Math.abs(d)} días de la cita registrada (${fechaISO(s.fechaCita)})`,
        detalle: { fechaCita: fechaISO(s.fechaCita), fechaAtencion: fechaISO(a.fecha), dias: d },
      });
    }
  }

  if (a.centroCosto) {
    if (a.centroCosto !== s.centroCosto) {
      alertas.push({
        tipo: 'CONTRATO_DIFERENTE', severidad: 'MEDIA',
        mensaje: `Centro de costo distinto: Hesego registró ${s.sedeContrato} y la IPS facturó al ${a.centroCosto}`,
        detalle: { hesego: s.centroCosto, ips: a.centroCosto, empresa: a.empresa },
      });
    }
  } else {
    alertas.push({
      tipo: 'CONTRATO_DIFERENTE', severidad: 'BAJA',
      mensaje: `La IPS no indicó centro de costo ("${a.empresa}"); Hesego registró ${s.sedeContrato}`,
      detalle: { hesego: s.centroCosto, ips: null, empresa: a.empresa },
    });
  }

  if (a.ciudad && !iguales(a.ciudad, s.ciudad)) {
    alertas.push({
      tipo: 'CIUDAD_DIFERENTE', severidad: 'BAJA',
      mensaje: `Ciudad distinta: la cita era en ${s.ciudad} y la IPS atendió en ${a.ciudad}`,
      detalle: { hesego: s.ciudad, ips: a.ciudad },
    });
  }

  if (a.ocupacion && !iguales(a.ocupacion, s.cargo)) {
    alertas.push({
      tipo: 'CARGO_DIFERENTE', severidad: 'BAJA',
      mensaje: `Cargo distinto: Hesego registró "${s.cargo}" y la IPS reporta "${a.ocupacion}"`,
      detalle: { hesego: s.cargo, ips: a.ocupacion },
    });
  }

  const solicitados = new Map(s.examenes.map((e) => [normalizar(e), e]));
  const cobrados = new Map(Object.keys(a.examenes).map((e) => [normalizar(e), e]));
  const noSolicitados = [...cobrados.entries()].filter(([k]) => !solicitados.has(k)).map(([, e]) => e);
  const noCobrados = [...solicitados.entries()].filter(([k]) => !cobrados.has(k)).map(([, e]) => e);
  if (noSolicitados.length) {
    const valor = noSolicitados.reduce((t, e) => t + a.examenes[e], 0);
    alertas.push({
      tipo: 'EXAMEN_NO_SOLICITADO', severidad: 'MEDIA',
      mensaje: `La IPS cobra exámenes que no se solicitaron: ${noSolicitados.join(', ')} (${fmt(valor)})`,
      detalle: { examenes: noSolicitados, valor },
    });
  }
  if (noCobrados.length) {
    alertas.push({
      tipo: 'EXAMEN_NO_COBRADO', severidad: 'BAJA',
      mensaje: `Exámenes solicitados que la IPS no reporta: ${noCobrados.join(', ')}`,
      detalle: { examenes: noCobrados },
    });
  }

  const diferencias: { examen: string; tarifa: number; cobrado: number }[] = [];
  for (const [examen, cobrado] of Object.entries(a.examenes)) {
    const tarifa = opciones.tarifas.get(claveTarifa(examen, a.ciudad || s.ciudad));
    if (tarifa !== undefined && tarifa !== cobrado) diferencias.push({ examen, tarifa, cobrado });
  }
  if (diferencias.length) {
    alertas.push({
      tipo: 'TARIFA_DIFERENTE', severidad: 'MEDIA',
      mensaje: `Valores distintos a la tarifa pactada en ${a.ciudad || s.ciudad}: ${diferencias.map((d) => `${d.examen} cobrado ${fmt(d.cobrado)} vs ${fmt(d.tarifa)}`).join('; ')}`,
      detalle: { diferencias },
    });
  }
  return alertas;
}

export const claveTarifa = (examen: string, ciudad: string) => `${normalizar(examen)}|${normalizar(ciudad)}`;

/** Con alertas ALTA o MEDIA la atención queda "con diferencias" y requiere verificación del admin. */
export function requiereVerificacion(alertas: AlertaPropuesta[]): boolean {
  return alertas.some((x) => x.severidad !== 'BAJA');
}
