import { BadRequestException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { config, ttlToMs } from '../config';
import { PrismaService } from '../prisma/prisma.service';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { hashPassword, sha256, tokenAleatorio, validarPolitica, verificarPassword } from '../common/password';

export interface Tokens { access: string; refresh: string }

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly audit: AuditoriaService,
  ) {}

  async login(email: string, password: string, ip: string, userAgent?: string) {
    const correo = (email ?? '').trim().toLowerCase();
    const u = await this.prisma.usuario.findUnique({ where: { email: correo } });
    const generico = new UnauthorizedException('Correo o contraseña incorrectos');
    if (!u || !u.activo) {
      await this.audit.registrar({ accion: 'LOGIN_FALLIDO', entidad: 'usuario', detalle: { email: correo }, ip });
      throw generico;
    }
    if (u.bloqueadoHasta && u.bloqueadoHasta > new Date()) {
      const min = Math.ceil((u.bloqueadoHasta.getTime() - Date.now()) / 60000);
      throw new UnauthorizedException(`Usuario bloqueado por intentos fallidos. Intente de nuevo en ${min} min.`);
    }
    if (!(await verificarPassword(password ?? '', u.passwordHash))) {
      const intentos = u.intentosFallidos + 1;
      const bloquear = intentos >= config.seguridad.maxIntentos;
      await this.prisma.usuario.update({
        where: { id: u.id },
        data: {
          intentosFallidos: bloquear ? 0 : intentos,
          bloqueadoHasta: bloquear ? new Date(Date.now() + config.seguridad.bloqueoMinutos * 60000) : null,
        },
      });
      await this.audit.registrar({ usuarioId: u.id, accion: bloquear ? 'USUARIO_BLOQUEADO' : 'LOGIN_FALLIDO', entidad: 'usuario', entidadId: u.id, ip });
      throw generico;
    }
    await this.prisma.usuario.update({
      where: { id: u.id },
      data: { intentosFallidos: 0, bloqueadoHasta: null, ultimoAcceso: new Date() },
    });
    await this.audit.registrar({ usuarioId: u.id, accion: 'LOGIN', entidad: 'usuario', entidadId: u.id, ip });
    const tokens = await this.emitir(u.id, ip, userAgent);
    return { tokens, usuario: this.publico(u) };
  }

  async refrescar(refresh: string | undefined, ip: string, userAgent?: string) {
    if (!refresh) throw new UnauthorizedException('Sesión no iniciada');
    const s = await this.prisma.sesion.findUnique({ where: { tokenHash: sha256(refresh) }, include: { usuario: true } });
    if (!s || s.revocadaEn || s.expiraEn < new Date() || !s.usuario.activo) {
      throw new UnauthorizedException('Sesión vencida');
    }
    await this.prisma.sesion.update({ where: { id: s.id }, data: { revocadaEn: new Date() } });
    const tokens = await this.emitir(s.usuarioId, ip, userAgent);
    return { tokens, usuario: this.publico(s.usuario) };
  }

  async logout(refresh: string | undefined, usuarioId?: string, ip?: string) {
    if (refresh) {
      await this.prisma.sesion.updateMany({ where: { tokenHash: sha256(refresh), revocadaEn: null }, data: { revocadaEn: new Date() } });
    }
    if (usuarioId) await this.audit.registrar({ usuarioId, accion: 'LOGOUT', entidad: 'usuario', entidadId: usuarioId, ip });
  }

  async cambiarPassword(usuarioId: string, actual: string, nueva: string, ip: string) {
    const u = await this.prisma.usuario.findUniqueOrThrow({ where: { id: usuarioId } });
    if (!(await verificarPassword(actual ?? '', u.passwordHash))) throw new BadRequestException('La contraseña actual no es correcta');
    const err = validarPolitica(nueva);
    if (err) throw new BadRequestException(err);
    if (await verificarPassword(nueva, u.passwordHash)) throw new BadRequestException('La nueva contraseña debe ser distinta a la actual');
    await this.prisma.usuario.update({
      where: { id: u.id },
      data: { passwordHash: await hashPassword(nueva), debeCambiarPassword: false },
    });
    await this.audit.registrar({ usuarioId, accion: 'CAMBIO_PASSWORD', entidad: 'usuario', entidadId: usuarioId, ip });
  }

  private async emitir(usuarioId: string, ip: string, userAgent?: string): Promise<Tokens> {
    const access = await this.jwt.signAsync({ sub: usuarioId }, { secret: config.jwt.accessSecret, expiresIn: Math.floor(ttlToMs(config.jwt.accessTtl) / 1000) });
    const refresh = tokenAleatorio();
    await this.prisma.sesion.create({
      data: {
        usuarioId,
        tokenHash: sha256(refresh),
        expiraEn: new Date(Date.now() + ttlToMs(config.jwt.refreshTtl)),
        ip,
        userAgent: userAgent?.slice(0, 300),
      },
    });
    return { access, refresh };
  }

  publico(u: { id: string; nombre: string; email: string; rol: string; debeCambiarPassword: boolean }) {
    return { id: u.id, nombre: u.nombre, email: u.email, rol: u.rol, debeCambiarPassword: u.debeCambiarPassword };
  }
}
