import { Body, Controller, Get, HttpCode, Post, Req, Res } from '@nestjs/common';
import type { Request, Response, CookieOptions } from 'express';
import { IsEmail, IsString, MinLength } from 'class-validator';
import { config, ttlToMs } from '../config';
import { IpCliente, PermitePasswordPendiente, Publico, UsuarioActual } from '../common/decorators';
import { COOKIE_ACCESS, COOKIE_REFRESH } from '../common/guards';
import type { UsuarioSesion } from '../common/types';
import { AuthService, Tokens } from './auth.service';

class LoginDto {
  @IsEmail({}, { message: 'Correo inválido' }) email: string;
  @IsString() @MinLength(1, { message: 'Ingrese la contraseña' }) password: string;
}
class CambiarPasswordDto {
  @IsString() actual: string;
  @IsString() nueva: string;
}

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  private cookies(res: Response, t: Tokens) {
    const base: CookieOptions = { httpOnly: true, secure: config.cookieSecure, sameSite: 'strict' };
    res.cookie(COOKIE_ACCESS, t.access, { ...base, path: '/', maxAge: ttlToMs(config.jwt.accessTtl) });
    res.cookie(COOKIE_REFRESH, t.refresh, { ...base, path: '/api/auth', maxAge: ttlToMs(config.jwt.refreshTtl) });
  }

  @Publico() @Post('login') @HttpCode(200)
  async login(@Body() dto: LoginDto, @IpCliente() ip: string, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const r = await this.auth.login(dto.email, dto.password, ip, req.headers['user-agent']);
    this.cookies(res, r.tokens);
    return r.usuario;
  }

  @Publico() @Post('refresh') @HttpCode(200)
  async refresh(@IpCliente() ip: string, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const r = await this.auth.refrescar(req.cookies?.[COOKIE_REFRESH], ip, req.headers['user-agent']);
    this.cookies(res, r.tokens);
    return r.usuario;
  }

  @Publico() @Post('logout') @HttpCode(200)
  async logout(@IpCliente() ip: string, @Req() req: Request & { user?: UsuarioSesion }, @Res({ passthrough: true }) res: Response) {
    await this.auth.logout(req.cookies?.[COOKIE_REFRESH], undefined, ip);
    res.clearCookie(COOKIE_ACCESS, { path: '/' });
    res.clearCookie(COOKIE_REFRESH, { path: '/api/auth' });
    return { ok: true };
  }

  @PermitePasswordPendiente() @Get('me')
  me(@UsuarioActual() u: UsuarioSesion) {
    return u;
  }

  @PermitePasswordPendiente() @Post('cambiar-password') @HttpCode(200)
  async cambiar(@UsuarioActual() u: UsuarioSesion, @Body() dto: CambiarPasswordDto, @IpCliente() ip: string) {
    await this.auth.cambiarPassword(u.id, dto.actual, dto.nueva, ip);
    return { ok: true };
  }
}
