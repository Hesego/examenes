import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as ExcelJS from 'exceljs';
import { PlantillaService } from '../src/plantilla/plantilla.service';
import { SolicitudesService } from '../src/solicitudes/solicitudes.service';

// Catálogo simulado (sin base de datos)
const ciudad = { id: 'c1', nombre: 'Espinal', activo: true };
const cat = {
  sedesContrato: [{ id: 'sc1', codigo: '620', nombre: 'Ctto 2258 Mantenimiento Espinal', activo: true }],
  cargos: [{ id: 'ca1', nombre: 'TECNICO ELECTRICISTA LINIERO', activo: true }],
  tiposExamen: [{ id: 't1', nombre: 'Ingreso', activo: true }],
  examenes: [{ id: 'e1', nombre: 'Audiometría', activo: true }, { id: 'e2', nombre: 'Visiometría', activo: true }],
  sedesIps: [{ id: 'ips1', nombre: 'IPS Centro', direccion: 'Calle 1', ciudadId: 'c1', ciudad, activo: true }],
};
const lista = (xs: { id: string }[]) => ({ findMany: async () => xs });
const prisma = {
  sedeContrato: lista(cat.sedesContrato), cargo: lista(cat.cargos), tipoExamen: lista(cat.tiposExamen),
  examen: lista(cat.examenes), sedeIps: lista(cat.sedesIps),
  solicitud: { findFirst: async () => null },
  cargaPlantilla: { create: async ({ data }: { data: Record<string, unknown> }) => ({ id: 'carga1', ...data }) },
};
const audit = { registrar: async () => undefined };
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const solicitudes = new SolicitudesService(prisma as any, audit as any, {} as any);
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const svc = new PlantillaService(prisma as any, audit as any, solicitudes);
const usuario = { id: 'u1', nombre: 'Prueba', email: 'p@x.co', rol: 'USUARIO' as const, debeCambiarPassword: false };

async function archivo(llenar: (ws: ExcelJS.Worksheet) => void) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load((await svc.generar()) as unknown as ArrayBuffer);
  llenar(wb.getWorksheet('PLANTILLA EXAMENES MEDICOS')!);
  return { originalname: 'p.xlsx', buffer: Buffer.from(await wb.xlsx.writeBuffer()) } as Express.Multer.File;
}

test('la plantilla generada trae listas desplegables vivas', async () => {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load((await svc.generar()) as unknown as ArrayBuffer);
  const ws = wb.getWorksheet('PLANTILLA EXAMENES MEDICOS')!;
  assert.equal(ws.getCell('A2').value, 'CÉDULA');
  assert.equal(ws.getCell('L2').value, 'Audiometría');
  const dv = ws.getCell('E3').dataValidation;
  assert.equal(dv?.type, 'list');
  assert.match(String(dv?.formulae?.[0]), /LISTAS/);
  assert.equal(wb.getWorksheet('LISTAS')!.getCell('A2').value, '620 - Ctto 2258 Mantenimiento Espinal');
});

test('plantilla sin registros se rechaza con mensaje', async () => {
  const f = await archivo(() => undefined);
  await assert.rejects(svc.previsualizar(f, usuario, '127.0.0.1'), /no tiene registros/);
});

test('plantilla diligenciada: fila válida y fila con errores', async () => {
  const en7dias = new Date(Date.now() + 7 * 86400000);
  const f = await archivo((ws) => {
    ws.getRow(3).values = ['1106780787', 'Fabian Arcesio Bran Diaz', 'fabian@correo.com', '3105551234', '620 - Ctto 2258 Mantenimiento Espinal',
      'TECNICO ELECTRICISTA LINIERO', 'Ingreso', 'IPS Centro · Espinal', new Date(Date.UTC(en7dias.getUTCFullYear(), en7dias.getUTCMonth(), en7dias.getUTCDate())), '07:30', 'En ayunas', 'X', 'x'];
    ws.getRow(4).values = ['abc', 'Juan', 'no-es-correo', '123', 'Otro contrato', '', 'Ingreso', '', '', '', '', '', ''];
  });
  const r = await svc.previsualizar(f, usuario, '127.0.0.1');
  assert.equal(r.filasTotal, 2);
  assert.equal(r.filasValidas, 1);
  assert.deepEqual(r.filas[0].errores, []);
  assert.deepEqual(r.filas[0].examenes, ['Audiometría', 'Visiometría']);
  assert.equal(r.filas[0].datos.horaCita, '07:30');
  const e = r.filas[1].errores.join(' | ');
  for (const t of ['Cédula', 'nombres y apellidos', 'Correo', 'Celular', 'Sede-contrato "Otro contrato"', 'Cargo', 'Sede de la IPS', 'Fecha', 'examen']) {
    assert.ok(e.toLowerCase().includes(t.toLowerCase()), `falta error: ${t} en ${e}`);
  }
});
