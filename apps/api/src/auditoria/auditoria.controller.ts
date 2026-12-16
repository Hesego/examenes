import { Controller, Get, Query } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { Roles } from '../common/decorators';
import { parsearFecha } from '../common/fechas';

@Roles('SUPER_ADMIN')
@Controller('auditoria')
export class AuditoriaController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async listar(@Query() q: { usuarioId?: string; accion?: string; entidad?: string; desde?: string; hasta?: string; pagina?: string }) {
    const where: Prisma.AuditoriaWhereInput = {};
    if (q.usuarioId) where.usuarioId = q.usuarioId;
    if (q.accion) where.accion = q.accion;
    if (q.entidad) where.entidad = q.entidad;
    const desde = parsearFecha(q.desde); const hasta = parsearFecha(q.hasta);
    if (desde || hasta) where.createdAt = { gte: desde ?? undefined, lt: hasta ? new Date(hasta.getTime() + 86_400_000) : undefined };
    const pagina = Math.max(Number(q.pagina) || 1, 1);
    const [total, items, acciones] = await Promise.all([
      this.prisma.auditoria.count({ where }),
      this.prisma.auditoria.findMany({ where, include: { usuario: { select: { nombre: true, email: true } } }, orderBy: { createdAt: 'desc' }, skip: (pagina - 1) * 50, take: 50 }),
      this.prisma.auditoria.findMany({ distinct: ['accion'], select: { accion: true }, orderBy: { accion: 'asc' } }),
    ]);
    return { total, pagina, tamano: 50, items: items.map((i) => ({ ...i, id: i.id.toString() })), acciones: acciones.map((a) => a.accion) };
  }
}
