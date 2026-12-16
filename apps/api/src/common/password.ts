import * as bcrypt from 'bcryptjs';
import { randomBytes, createHash } from 'crypto';

export const hashPassword = (p: string) => bcrypt.hash(p, 12);
export const verificarPassword = (p: string, h: string) => bcrypt.compare(p, h);

/** Política: mínimo 10 caracteres, con mayúscula, minúscula y número. */
export function validarPolitica(p: string): string | null {
  if (!p || p.length < 10) return 'La contraseña debe tener al menos 10 caracteres';
  if (!/[A-Z]/.test(p) || !/[a-z]/.test(p) || !/\d/.test(p)) {
    return 'La contraseña debe combinar mayúsculas, minúsculas y números';
  }
  return null;
}

/** Contraseña temporal legible para usuarios nuevos o restablecidos. */
export function passwordTemporal(): string {
  const base = randomBytes(9).toString('base64').replace(/[^A-Za-z0-9]/g, '').slice(0, 8);
  return `Hs${base}${Math.floor(10 + Math.random() * 89)}`;
}

export const tokenAleatorio = () => randomBytes(32).toString('base64url');
export const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');
