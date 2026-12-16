import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import type { Rol } from '@prisma/client';
import type { RequestConUsuario } from './types';

export const PUBLIC_KEY = 'esPublico';
/** Ruta sin sesión (login, refresh, salud). */
export const Publico = () => SetMetadata(PUBLIC_KEY, true);

export const ROLES_KEY = 'roles';
/** Restringe la ruta a estos roles. */
export const Roles = (...roles: Rol[]) => SetMetadata(ROLES_KEY, roles);

export const PERMITE_PASSWORD_PENDIENTE = 'permitePasswordPendiente';
/** Ruta accesible aunque el usuario aún deba cambiar su contraseña. */
export const PermitePasswordPendiente = () => SetMetadata(PERMITE_PASSWORD_PENDIENTE, true);

export const UsuarioActual = createParamDecorator((_: unknown, ctx: ExecutionContext) => {
  const req = ctx.switchToHttp().getRequest<RequestConUsuario>();
  return req.user;
});

export const IpCliente = createParamDecorator((_: unknown, ctx: ExecutionContext) => {
  const req = ctx.switchToHttp().getRequest<RequestConUsuario>();
  const fwd = req.headers['x-forwarded-for'];
  const ip = (Array.isArray(fwd) ? fwd[0] : fwd)?.split(',')[0]?.trim() || req.ip || '';
  return ip;
});
