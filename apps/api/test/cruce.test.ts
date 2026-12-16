import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'fs';
import * as path from 'path';
import * as ExcelJS from 'exceljs';
import { compararNombres, normalizar, limpiarCelular } from '../src/common/texto';
import { parsearFecha, parsearHora } from '../src/common/fechas';
import { leerInformeIps, extraerCentroCosto } from '../src/ips/parser';
import { compararAtencion, elegirSolicitud, requiereVerificacion, claveTarifa, type SolicitudCruce } from '../src/ips/cruce';

test('normalizar quita tildes y signos', () => {
  assert.equal(normalizar('  Ibagué / Tolima '), 'IBAGUE TOLIMA');
  assert.equal(normalizar('Cambio de Ocupación'), 'CAMBIO DE OCUPACION');
});

test('nombres: ignora orden y acepta apellido omitido', () => {
  assert.equal(compararNombres('PORRAS ARIAS JOHN ARISMENDI', 'John Arismendi Porras Arias').coincide, true);
  assert.equal(compararNombres('DIEGO ALFONSO VALENCIA', 'DIEGO ALFONSO VALENCIA GOMEZ').coincide, true);
  assert.equal(compararNombres('JOSE LUIS ARANA QUINTERO', 'JOSE DAVID SANCHEZ HERNANDEZ').coincide, false);
  assert.equal(compararNombres('JUAN', 'JUAN PEREZ').coincide, false);
});

test('fechas y horas', () => {
  assert.equal(parsearFecha('2026-11-03')?.toISOString().slice(0, 10), '2026-11-03');
  assert.equal(parsearFecha('03/11/2026')?.toISOString().slice(0, 10), '2026-11-03');
  assert.equal(parsearFecha('31/02/2026'), null);
  assert.equal(parsearHora('7:30'), '07:30');
  assert.equal(parsearHora('2:15 p. m.'), '14:15');
  assert.equal(parsearHora(0.3125), '07:30');
  assert.equal(parsearHora('25:00'), null);
  assert.equal(limpiarCelular('+57 310 555 1234'), '3105551234');
});

test('centro de costo desde la columna Empresa', () => {
  assert.equal(extraerCentroCosto('HESEGO INGENIERIA S.A.S./Espinal/Ingresos y Egresos/620/Ctto 2258 Mantenimiento Espinal'), '620');
  assert.equal(extraerCentroCosto('HESEGO INGENIERIA S.A.S./Ingresos y Egresos'), null);
});

const base: SolicitudCruce = {
  id: 's1', consecutivo: 1, cedula: '1006289945', nombre: 'GUSTAVO ADOLFO MORENO CAMPO', tipoExamen: 'Ingreso',
  ciudad: 'Tuluá', cargo: 'AUXILIAR LYR', centroCosto: '1012', sedeContrato: '1012 - Ctto 2876 2022 Lectura y Reparto Zarzal',
  examenes: ['Audiometría', 'Evaluacion sicosensometrica', 'Historia clínica digital de ingreso', 'Visiometría'],
  fechaCita: parsearFecha('2026-11-12')!,
};
const fila = {
  fila: 24, documento: '1006289945', comprobante: 'C1795440Rx57', fecha: parsearFecha('2026-11-12'),
  empresa: 'HESEGO INGENIERIA S.A.S./Tulua/Ingresos y Egresos/1012/Ctto 2876 2022 Lectura y Reparto Zarzal', centroCosto: '1012',
  ciudad: 'Tuluá', nombre: 'GUSTAVO ADOLFO MORENO CAMPO', ocupacion: 'AUXILIAR LYR', tipoExamen: 'Ingreso',
  examenes: { 'Audiometría': 25600, 'Evaluacion sicosensometrica': 42900, 'Historia clínica digital de ingreso': 41300, 'Visiometría': 14600 },
  total: 124400,
};

test('cruce: todo coincide → sin alertas', () => {
  const al = compararAtencion(fila, base, { ventanaDias: 30, tarifas: new Map() });
  assert.deepEqual(al, []);
});

test('cruce: otra persona con la misma cédula → alerta de identidad', () => {
  const al = compararAtencion({ ...fila, nombre: 'CARLOS PEREZ GOMEZ' }, base, { ventanaDias: 30, tarifas: new Map() });
  assert.ok(al.some((a) => a.tipo === 'NOMBRE_DIFERENTE' && a.severidad === 'ALTA'));
  assert.equal(requiereVerificacion(al), true);
});

test('cruce: exámenes no solicitados, tarifa y centro de costo', () => {
  const tarifas = new Map([[claveTarifa('Audiometría', 'Tuluá'), 24000]]);
  const al = compararAtencion({ ...fila, centroCosto: '620', examenes: { ...fila.examenes, 'Glucosa en suero': 13300 } }, base, { ventanaDias: 30, tarifas });
  const tipos = al.map((a) => a.tipo).sort();
  assert.deepEqual(tipos, ['CONTRATO_DIFERENTE', 'EXAMEN_NO_SOLICITADO', 'TARIFA_DIFERENTE']);
});

test('elegir solicitud: prefiere el mismo tipo y la fecha más cercana', () => {
  const ingreso = { ...base, id: 'a', consecutivo: 1, tipoExamen: 'Ingreso', fechaCita: parsearFecha('2026-01-10')! };
  const egreso = { ...base, id: 'b', consecutivo: 2, tipoExamen: 'Egreso', fechaCita: parsearFecha('2026-11-10')! };
  const ingreso2 = { ...base, id: 'c', consecutivo: 3, tipoExamen: 'Ingreso', fechaCita: parsearFecha('2026-11-11')! };
  assert.equal(elegirSolicitud({ tipoExamen: 'Egreso', fecha: parsearFecha('2026-11-12') }, [ingreso, egreso, ingreso2], 30)?.id, 'b');
  assert.equal(elegirSolicitud({ tipoExamen: 'Ingreso', fecha: parsearFecha('2026-11-12') }, [ingreso, egreso, ingreso2], 30)?.id, 'c');
  assert.equal(elegirSolicitud({ tipoExamen: 'Ingreso', fecha: null }, [], 30), null);
});

// Prueba con el informe real (solo si el archivo está en la carpeta; no se versiona)
const raiz = path.resolve(__dirname, '..', '..', '..');
const real = fs.readdirSync(raiz).find((f) => /Informe atenciones.*\.xlsx$/i.test(f));
test('lee el informe real de la IPS, incluidas las filas ocultas por el filtro', { skip: !real }, async () => {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(path.join(raiz, real!));
  const { filas, examenes, errores } = leerInformeIps(wb.worksheets[0]);
  assert.deepEqual(errores, []);
  assert.equal(filas.length, 56);
  assert.equal(examenes.length, 14);
  assert.equal(filas.reduce((t, f) => t + f.total, 0), 9_418_400);
  assert.ok(filas.every((f) => f.fecha), 'todas las fechas (texto o fecha) se interpretan');
  const tipos = new Set(filas.map((f) => f.tipoExamen));
  assert.deepEqual([...tipos].sort(), ['Cambio de Ocupación', 'Egreso', 'Ingreso']);
  const conCC = filas.filter((f) => f.centroCosto).length;
  assert.equal(conCC, 53);
});
