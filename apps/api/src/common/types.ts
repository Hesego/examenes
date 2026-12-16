import type { Request } from 'express';
import type { Rol } from '@prisma/client';

export interface UsuarioSesion {
  id: string;
  nombre: string;
  email: string;
  rol: Rol;
  debeCambiarPassword: boolean;
}

export type RequestConUsuario = Request & { user?: UsuarioSesion };

export const esAdmin = (u: UsuarioSesion) => u.rol === 'ADMIN' || u.rol === 'SUPER_ADMIN';
