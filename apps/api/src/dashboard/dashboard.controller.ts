import { Controller, Get } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { UsuarioActual } from '../common/decorators';
import { esAdmin, type UsuarioSesion } from '../common/types';
import { hoyColombia } from '../common/fechas';

@Controller('dashboard')
export class DashboardController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async resumen(@UsuarioActual() u: UsuarioSesion) {
    const base: Prisma.SolicitudWhereInput = { eliminado: false, ...(esAdmin(u) ? {} : { creadoPorId: u.id }) };
    const hoy = hoyColombia();
    const [porEstado, proximas, alertas, pendientesResultado, catalogosVacios, ultimoInforme] = await Promise.all([
      this.prisma.solicitud.groupBy({ by: ['estadoCruce'], where: base, _count: true }),
      this.prisma.solicitud.findMany({
        where: { ...base, fechaCita: { gte: hoy } },
        include: { tipoExamen: true, sedeIps: true, ciudad: true },
        orderBy: [{ fechaCita: 'asc' }, { horaCita: 'asc' }],
        take: 8,
      }),
      this.prisma.alerta.groupBy({
        by: ['severidad'],
        where: { estado: 'ABIERTA', ...(esAdmin(u) ? {} : { solicitud: { creadoPorId: u.id, eliminado: false } }) },
        _count: true,
      }),
      esAdmin(u)
        ? this.prisma.solicitud.count({ where: { eliminado: false, estadoCruce: { in: ['CONCILIADO', 'VERIFICADO'] }, aptitud: null } })
        : Promise.resolve(0),
      esAdmin(u)
        ? Promise.all([
            this.prisma.sedeContrato.count({ where: { activo: true } }),
            this.prisma.cargo.count({ where: { activo: true } }),
            this.prisma.tipoExamen.count({ where: { activo: true } }),
            this.prisma.examen.count({ where: { activo: true } }),
            this.prisma.sedeIps.count({ where: { activo: true } }),
          ]).then(([a, b, c, d, e]) => ({ sedesContrato: a, cargos: b, tiposExamen: c, examenes: d, sedesIps: e }))
        : Promise.resolve(null),
      esAdmin(u) ? this.prisma.informeIps.findFirst({ orderBy: { createdAt: 'desc' }, select: { id: true, archivoNombre: true, createdAt: true, totalFilas: true, totalValor: true } }) : Promise.resolve(null),
    ]);
    return {
      porEstado: Object.fromEntries(porEstado.map((x) => [x.estadoCruce, x._count])),
      total: porEstado.reduce((t, x) => t + x._count, 0),
      proximas,
      alertas: Object.fromEntries(alertas.map((x) => [x.severidad, x._count])),
      pendientesResultado,
      catalogos: catalogosVacios,
      ultimoInforme,
    };
  }
}
