import {
  BadRequestException, Body, Controller, Get, NotFoundException, Param, ParseUUIDPipe, Patch, Post, Query,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { IpCliente, Roles, UsuarioActual } from '../common/decorators';
import { esAdmin, type UsuarioSesion } from '../common/types';

/** Catálogos simples: cada uno con sus campos de texto obligatorios. */
const SIMPLES = {
  'sedes-contrato': { modelo: 'sedeContrato', campos: ['codigo', 'nombre'], orden: { codigo: 'asc' } },
  cargos: { modelo: 'cargo', campos: ['nombre'], orden: { nombre: 'asc' } },
  ciudades: { modelo: 'ciudad', campos: ['nombre'], orden: { nombre: 'asc' } },
  'tipos-examen': { modelo: 'tipoExamen', campos: ['nombre'], orden: { nombre: 'asc' } },
  examenes: { modelo: 'examen', campos: ['nombre'], orden: { nombre: 'asc' } },
} as const;
type NombreSimple = keyof typeof SIMPLES;

const ETIQUETAS: Record<string, string> = {
  codigo: 'el código de centro de costo', nombre: 'el nombre', direccion: 'la dirección', ciudadId: 'la ciudad',
  examenId: 'el examen', valor: 'el valor',
};

type Body = Record<string, unknown>;

@Controller('catalogos')
export class CatalogosController {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditoriaService) {}

  /** Todos los catálogos activos de una vez (para formularios). */
  @Get()
  async todos() {
    const [sedesContrato, cargos, ciudades, tiposExamen, examenes, sedesIps] = await Promise.all([
      this.prisma.sedeContrato.findMany({ where: { activo: true }, orderBy: { codigo: 'asc' } }),
      this.prisma.cargo.findMany({ where: { activo: true }, orderBy: { nombre: 'asc' } }),
      this.prisma.ciudad.findMany({ where: { activo: true }, orderBy: { nombre: 'asc' } }),
      this.prisma.tipoExamen.findMany({ where: { activo: true }, orderBy: { nombre: 'asc' } }),
      this.prisma.examen.findMany({ where: { activo: true }, orderBy: { nombre: 'asc' } }),
      this.prisma.sedeIps.findMany({ where: { activo: true }, include: { ciudad: true }, orderBy: { nombre: 'asc' } }),
    ]);
    return { sedesContrato, cargos, ciudades, tiposExamen, examenes, sedesIps };
  }

  // ----------------------------------------------------------- Sedes IPS
  @Get('sedes-ips')
  sedesIps(@Query('todos') todos: string, @UsuarioActual() u: UsuarioSesion) {
    return this.prisma.sedeIps.findMany({
      where: todos === '1' && esAdmin(u) ? {} : { activo: true },
      include: { ciudad: true },
      orderBy: [{ activo: 'desc' }, { nombre: 'asc' }],
    });
  }

  @Roles('ADMIN', 'SUPER_ADMIN') @Post('sedes-ips')
  async crearSedeIps(@Body() b: Body, @UsuarioActual() u: UsuarioSesion, @IpCliente() ip: string) {
    const data = this.campos(b, ['nombre', 'direccion', 'ciudadId'], ['telefono']);
    const r = await this.guardar(() => this.prisma.sedeIps.create({ data: data as Prisma.SedeIpsUncheckedCreateInput, include: { ciudad: true } }));
    await this.audit.registrar({ usuarioId: u.id, accion: 'CREAR', entidad: 'sede_ips', entidadId: r.id, detalle: data, ip });
    return r;
  }

  @Roles('ADMIN', 'SUPER_ADMIN') @Patch('sedes-ips/:id')
  async editarSedeIps(@Param('id', ParseUUIDPipe) id: string, @Body() b: Body, @UsuarioActual() u: UsuarioSesion, @IpCliente() ip: string) {
    const data = this.campos(b, [], ['nombre', 'direccion', 'ciudadId', 'telefono'], true);
    const r = await this.guardar(() => this.prisma.sedeIps.update({ where: { id }, data, include: { ciudad: true } }));
    await this.audit.registrar({ usuarioId: u.id, accion: 'EDITAR', entidad: 'sede_ips', entidadId: id, detalle: data, ip });
    return r;
  }

  // ----------------------------------------------------------- Tarifas
  @Roles('ADMIN', 'SUPER_ADMIN') @Get('tarifas')
  tarifas() {
    return this.prisma.tarifa.findMany({
      include: { examen: true, ciudad: true },
      orderBy: [{ ciudad: { nombre: 'asc' } }, { examen: { nombre: 'asc' } }],
    });
  }

  /** Crea o actualiza la tarifa de un examen en una ciudad. */
  @Roles('ADMIN', 'SUPER_ADMIN') @Post('tarifas')
  async guardarTarifa(@Body() b: Body, @UsuarioActual() u: UsuarioSesion, @IpCliente() ip: string) {
    const examenId = String(b.examenId ?? '');
    const ciudadId = String(b.ciudadId ?? '');
    const valor = Math.round(Number(b.valor));
    if (!examenId || !ciudadId) throw new BadRequestException('Seleccione el examen y la ciudad');
    if (!Number.isFinite(valor) || valor < 0) throw new BadRequestException('El valor debe ser un número positivo');
    const activo = b.activo === undefined ? true : Boolean(b.activo);
    const r = await this.guardar(() =>
      this.prisma.tarifa.upsert({
        where: { examenId_ciudadId: { examenId, ciudadId } },
        create: { examenId, ciudadId, valor, activo },
        update: { valor, activo },
        include: { examen: true, ciudad: true },
      }),
    );
    await this.audit.registrar({ usuarioId: u.id, accion: 'GUARDAR', entidad: 'tarifa', entidadId: r.id, detalle: { examenId, ciudadId, valor, activo }, ip });
    return r;
  }

  // ----------------------------------------------------------- Catálogos simples
  @Get(':catalogo')
  listar(@Param('catalogo') catalogo: string, @Query('todos') todos: string, @UsuarioActual() u: UsuarioSesion) {
    const def = this.def(catalogo);
    return this.delegado(def.modelo).findMany({
      where: todos === '1' && esAdmin(u) ? {} : { activo: true },
      orderBy: [{ activo: 'desc' }, def.orden],
    });
  }

  @Roles('ADMIN', 'SUPER_ADMIN') @Post(':catalogo')
  async crear(@Param('catalogo') catalogo: string, @Body() b: Body, @UsuarioActual() u: UsuarioSesion, @IpCliente() ip: string) {
    const def = this.def(catalogo);
    const data = this.campos(b, [...def.campos], []);
    const r = await this.guardar<{ id: string }>(() => this.delegado(def.modelo).create({ data }));
    await this.audit.registrar({ usuarioId: u.id, accion: 'CREAR', entidad: def.modelo, entidadId: r.id, detalle: data, ip });
    return r;
  }

  @Roles('ADMIN', 'SUPER_ADMIN') @Patch(':catalogo/:id')
  async editar(
    @Param('catalogo') catalogo: string, @Param('id', ParseUUIDPipe) id: string, @Body() b: Body,
    @UsuarioActual() u: UsuarioSesion, @IpCliente() ip: string,
  ) {
    const def = this.def(catalogo);
    const data = this.campos(b, [], [...def.campos], true);
    const r = await this.guardar<{ id: string }>(() => this.delegado(def.modelo).update({ where: { id }, data }));
    await this.audit.registrar({ usuarioId: u.id, accion: 'EDITAR', entidad: def.modelo, entidadId: id, detalle: data, ip });
    return r;
  }

  // ----------------------------------------------------------- utilidades
  private def(catalogo: string) {
    const d = SIMPLES[catalogo as NombreSimple];
    if (!d) throw new NotFoundException('Catálogo no existe');
    return d;
  }

  // Los catálogos simples comparten la misma forma (id, campos de texto, activo).
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private delegado(modelo: string): any {
    return (this.prisma as unknown as Record<string, unknown>)[modelo];
  }

  private campos(b: Body, requeridos: string[], opcionales: string[], conActivo = false): Record<string, unknown> {
    const out: Record<string, unknown> = {};
    for (const c of requeridos) {
      const v = typeof b[c] === 'string' ? (b[c] as string).trim().replace(/\s+/g, ' ') : '';
      if (!v) throw new BadRequestException(`Ingrese ${ETIQUETAS[c] ?? c}`);
      out[c] = v;
    }
    for (const c of opcionales) {
      if (b[c] === undefined) continue;
      const v = typeof b[c] === 'string' ? (b[c] as string).trim().replace(/\s+/g, ' ') : null;
      if (requeridos.length === 0 && ['nombre', 'codigo', 'direccion', 'ciudadId'].includes(c) && !v) {
        throw new BadRequestException(`Ingrese ${ETIQUETAS[c] ?? c}`);
      }
      out[c] = v || null;
    }
    if (conActivo && typeof b.activo === 'boolean') out.activo = b.activo;
    return out;
  }

  private async guardar<T>(fn: () => Promise<T>): Promise<T> {
    try {
      return await fn();
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError) {
        if (e.code === 'P2002') throw new BadRequestException('Ya existe un registro con ese valor');
        if (e.code === 'P2025') throw new NotFoundException('Registro no encontrado');
        if (e.code === 'P2003') throw new BadRequestException('La referencia seleccionada no existe');
      }
      throw e;
    }
  }
}
