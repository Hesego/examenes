import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { SchedulerRegistry } from '@nestjs/schedule';
import { CronJob } from 'cron';
import { config } from '../config';
import { PrismaService } from '../prisma/prisma.service';
import { SolicitudesService } from '../solicitudes/solicitudes.service';
import { AlertasService } from './alertas.service';

/** Tareas programadas (hora de Colombia): solicitudes no reportadas y reintento de correos fallidos. */
@Injectable()
export class TareasService implements OnModuleInit {
  private readonly log = new Logger('Tareas');
  constructor(
    private readonly registry: SchedulerRegistry,
    private readonly alertas: AlertasService,
    private readonly prisma: PrismaService,
    private readonly solicitudes: SolicitudesService,
  ) {}

  onModuleInit() {
    const diaria = new CronJob(config.alertasCron, () => void this.diaria(), null, false, 'America/Bogota');
    const correos = new CronJob('*/30 * * * *', () => void this.reintentarCorreos(), null, false, 'America/Bogota');
    this.registry.addCronJob('alertas-diarias', diaria);
    this.registry.addCronJob('reintento-correos', correos);
    diaria.start();
    correos.start();
    this.log.log(`Alertas diarias programadas con "${config.alertasCron}"`);
  }

  async diaria() {
    try {
      const n = await this.alertas.revisarNoReportadas();
      this.log.log(`Revisión diaria: ${n} solicitudes marcadas como no reportadas`);
    } catch (e) {
      this.log.error(`Revisión diaria falló: ${(e as Error).message}`);
    }
  }

  async reintentarCorreos() {
    const fallidos = await this.prisma.solicitud.findMany({
      where: { eliminado: false, correoEstado: { in: ['FALLIDO', 'PENDIENTE'] }, correoIntentos: { lt: 5 }, createdAt: { lt: new Date(Date.now() - 5 * 60_000) } },
      select: { id: true },
      take: 50,
    });
    for (const s of fallidos) await this.solicitudes.enviarCorreo(s.id);
    if (fallidos.length) this.log.log(`Reintento de correos: ${fallidos.length}`);
  }
}
