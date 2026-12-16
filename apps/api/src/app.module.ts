import { Controller, Get, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ScheduleModule } from '@nestjs/schedule';
import { PrismaModule } from './prisma/prisma.service';
import { AuditoriaModule } from './auditoria/auditoria.service';
import { CorreoModule } from './correo/correo.service';
import { AuthModule } from './auth/auth.module';
import { AuthGuard } from './common/guards';
import { Publico } from './common/decorators';
import { UsuariosController } from './usuarios/usuarios.controller';
import { CatalogosController } from './catalogos/catalogos.controller';
import { SolicitudesController } from './solicitudes/solicitudes.controller';
import { SolicitudesService } from './solicitudes/solicitudes.service';
import { PlantillaController } from './plantilla/plantilla.controller';
import { PlantillaService } from './plantilla/plantilla.service';
import { IpsController } from './ips/ips.controller';
import { IpsService } from './ips/ips.service';
import { AlertasController } from './alertas/alertas.controller';
import { AlertasService } from './alertas/alertas.service';
import { TareasService } from './alertas/tareas.service';
import { ExportarController } from './exportar/exportar.controller';
import { AuditoriaController } from './auditoria/auditoria.controller';
import { DashboardController } from './dashboard/dashboard.controller';
import { PrismaService } from './prisma/prisma.service';

@Controller('salud')
class SaludController {
  constructor(private readonly prisma: PrismaService) {}
  @Publico() @Get()
  async salud() {
    await this.prisma.$queryRaw`SELECT 1`;
    return { ok: true };
  }
}

@Module({
  imports: [ScheduleModule.forRoot(), PrismaModule, AuditoriaModule, CorreoModule, AuthModule],
  controllers: [
    SaludController, UsuariosController, CatalogosController, SolicitudesController, PlantillaController,
    IpsController, AlertasController, ExportarController, AuditoriaController, DashboardController,
  ],
  providers: [
    { provide: APP_GUARD, useClass: AuthGuard },
    SolicitudesService, PlantillaService, IpsService, AlertasService, TareasService,
  ],
})
export class AppModule {}
