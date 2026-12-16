import {
  CanActivate, ExecutionContext, ForbiddenException, Injectable, UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import type { Rol } from '@prisma/client';
import { config } from '../config';
import { PrismaService } from '../prisma/prisma.service';
import { PERMITE_PASSWORD_PENDIENTE, PUBLIC_KEY, ROLES_KEY } from './decorators';
import type { RequestConUsuario } from './types';

export const COOKIE_ACCESS = 'rrhh_at';
export const COOKIE_REFRESH = 'rrhh_rt';
export const HEADER_CSRF = 'x-requested-with';
export const VALOR_CSRF = 'rrhh-web';

/**
 * Guard global: protección CSRF (cabecera obligatoria en peticiones que modifican),
 * sesión por cookie JWT, cambio de contraseña obligatorio y roles.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest<RequestConUsuario>();
    const targets = [ctx.getHandler(), ctx.getClass()];

    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && req.headers[HEADER_CSRF] !== VALOR_CSRF) {
      throw new ForbiddenException('Solicitud no permitida');
    }

    if (this.reflector.getAllAndOverride<boolean>(PUBLIC_KEY, targets)) return true;

    const token = req.cookies?.[COOKIE_ACCESS];
    if (!token) throw new UnauthorizedException('Sesión no iniciada');
    let payload: { sub: string };
    try {
      payload = await this.jwt.verifyAsync(token, { secret: config.jwt.accessSecret });
    } catch {
      throw new UnauthorizedException('Sesión vencida');
    }
    const u = await this.prisma.usuario.findUnique({ where: { id: payload.sub } });
    if (!u || !u.activo) throw new UnauthorizedException('Usuario inactivo');
    req.user = { id: u.id, nombre: u.nombre, email: u.email, rol: u.rol, debeCambiarPassword: u.debeCambiarPassword };

    if (u.debeCambiarPassword && !this.reflector.getAllAndOverride<boolean>(PERMITE_PASSWORD_PENDIENTE, targets)) {
      throw new ForbiddenException({ message: 'Debe cambiar su contraseña', code: 'PASSWORD_CHANGE_REQUIRED' });
    }

    const roles = this.reflector.getAllAndOverride<Rol[] | undefined>(ROLES_KEY, targets);
    if (roles?.length && !roles.includes(u.rol)) throw new ForbiddenException('No tiene permiso para esta acción');
    return true;
  }
}
