import { BadRequestException, Body, Controller, Get, NotFoundException, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { Rol } from '@prisma/client';
import { IsBoolean, IsEmail, IsEnum, IsOptional, IsString, MinLength } from 'class-validator';
import { PrismaService } from '../prisma/prisma.service';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { IpCliente, Roles, UsuarioActual } from '../common/decorators';
import type { UsuarioSesion } from '../common/types';
import { hashPassword, passwordTemporal } from '../common/password';
import { CorreoService } from '../correo/correo.service';

class CrearUsuarioDto {
  @IsString() @MinLength(3, { message: 'Ingrese el nombre completo' }) nombre: string;
  @IsEmail({}, { message: 'Correo inválido' }) email: string;
  @IsEnum(Rol, { message: 'Rol inválido' }) rol: Rol;
}
class EditarUsuarioDto {
  @IsOptional() @IsString() @MinLength(3) nombre?: string;
  @IsOptional() @IsEnum(Rol) rol?: Rol;
  @IsOptional() @IsBoolean() activo?: boolean;
}

const SELECT = {
  id: true, nombre: true, email: true, rol: true, activo: true, debeCambiarPassword: true,
  bloqueadoHasta: true, ultimoAcceso: true, createdAt: true,
} as const;

@Roles('SUPER_ADMIN')
@Controller('usuarios')
export class UsuariosController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditoriaService,
    private readonly correo: CorreoService,
  ) {}

  @Get()
  listar() {
    return this.prisma.usuario.findMany({ select: SELECT, orderBy: [{ activo: 'desc' }, { nombre: 'asc' }] });
  }

  @Post()
  async crear(@Body() dto: CrearUsuarioDto, @UsuarioActual() yo: UsuarioSesion, @IpCliente() ip: string) {
    const email = dto.email.trim().toLowerCase();
    if (await this.prisma.usuario.findUnique({ where: { email } })) throw new BadRequestException('Ya existe un usuario con ese correo');
    const temporal = passwordTemporal();
    const u = await this.prisma.usuario.create({
      data: { nombre: dto.nombre.trim(), email, rol: dto.rol, passwordHash: await hashPassword(temporal), debeCambiarPassword: true },
      select: SELECT,
    });
    await this.audit.registrar({ usuarioId: yo.id, accion: 'CREAR', entidad: 'usuario', entidadId: u.id, detalle: { email, rol: dto.rol }, ip });
    const correoEnviado = await this.correo.enviarAccesoUsuario(u.nombre, u.email, temporal, false);
    return { usuario: u, passwordTemporal: temporal, correoEnviado };
  }

  @Patch(':id')
  async editar(@Param('id', ParseUUIDPipe) id: string, @Body() dto: EditarUsuarioDto, @UsuarioActual() yo: UsuarioSesion, @IpCliente() ip: string) {
    const antes = await this.prisma.usuario.findUnique({ where: { id }, select: SELECT });
    if (!antes) throw new NotFoundException('Usuario no encontrado');
    if (id === yo.id && (dto.activo === false || (dto.rol && dto.rol !== 'SUPER_ADMIN'))) {
      throw new BadRequestException('No puede desactivarse ni quitarse el rol de super admin a sí mismo');
    }
    const u = await this.prisma.usuario.update({
      where: { id },
      data: { nombre: dto.nombre?.trim(), rol: dto.rol, activo: dto.activo },
      select: SELECT,
    });
    if (dto.activo === false) await this.prisma.sesion.updateMany({ where: { usuarioId: id, revocadaEn: null }, data: { revocadaEn: new Date() } });
    await this.audit.registrar({ usuarioId: yo.id, accion: 'EDITAR', entidad: 'usuario', entidadId: id, detalle: { antes, cambios: dto }, ip });
    return u;
  }

  @Post(':id/restablecer-password')
  async restablecer(@Param('id', ParseUUIDPipe) id: string, @UsuarioActual() yo: UsuarioSesion, @IpCliente() ip: string) {
    const u = await this.prisma.usuario.findUnique({ where: { id } });
    if (!u) throw new NotFoundException('Usuario no encontrado');
    const temporal = passwordTemporal();
    await this.prisma.usuario.update({
      where: { id },
      data: { passwordHash: await hashPassword(temporal), debeCambiarPassword: true, intentosFallidos: 0, bloqueadoHasta: null },
    });
    await this.prisma.sesion.updateMany({ where: { usuarioId: id, revocadaEn: null }, data: { revocadaEn: new Date() } });
    await this.audit.registrar({ usuarioId: yo.id, accion: 'RESTABLECER_PASSWORD', entidad: 'usuario', entidadId: id, ip });
    const correoEnviado = await this.correo.enviarAccesoUsuario(u.nombre, u.email, temporal, true);
    return { passwordTemporal: temporal, correoEnviado };
  }
}
