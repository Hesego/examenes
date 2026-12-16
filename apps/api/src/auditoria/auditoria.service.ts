import { Global, Injectable, Logger, Module } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

export interface EventoAuditoria {
  usuarioId?: string | null;
  accion: string;
  entidad: string;
  entidadId?: string | null;
  detalle?: unknown;
  ip?: string | null;
}

/** Registro de auditoría: solo inserción (el rol de la API no puede editar ni borrar esta tabla). */
@Injectable()
export class AuditoriaService {
  private readonly log = new Logger('Auditoria');
  constructor(private readonly prisma: PrismaService) {}

  async registrar(e: EventoAuditoria, tx?: Prisma.TransactionClient) {
    const db = tx ?? this.prisma;
    try {
      await db.auditoria.create({
        data: {
          usuarioId: e.usuarioId ?? null,
          accion: e.accion,
          entidad: e.entidad,
          entidadId: e.entidadId ?? null,
          detalle: e.detalle === undefined ? undefined : (JSON.parse(JSON.stringify(e.detalle)) as Prisma.InputJsonValue),
          ip: e.ip ?? null,
        },
      });
    } catch (err) {
      if (tx) throw err;
      this.log.error(`No se pudo registrar ${e.accion} ${e.entidad}: ${(err as Error).message}`);
    }
  }
}

@Global()
@Module({ providers: [AuditoriaService], exports: [AuditoriaService] })
export class AuditoriaModule {}
