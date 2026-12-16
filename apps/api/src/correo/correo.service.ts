import { Global, Injectable, Logger, Module } from '@nestjs/common';
import * as nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';
import { config } from '../config';
import { fechaLarga, horaLegible } from '../common/fechas';

/** Paleta del Manual de Marca (en correo se usa Arial, la sustituta oficial). */
const C = {
  tinta: '#14313B', tealProfundo: '#0A7D8C', tealVivo: '#00AEC6', naranja: '#FF6B1A',
  naranjaProfundo: '#B45309', navy: '#0E4A57', papel: '#F1F5F7', linea: '#E2EAED', secundario: '#3B565F',
};

const esc = (s: unknown) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

function plantilla(titulo: string, kicker: string, cuerpo: string): string {
  return `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(titulo)}</title></head>
<body style="margin:0;padding:0;background:${C.papel};font-family:Arial,Helvetica,sans-serif;color:${C.tinta}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.papel};padding:24px 12px"><tr><td align="center">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#ffffff;border:1px solid ${C.linea};border-radius:16px;overflow:hidden">
<tr><td style="background:${C.navy};padding:22px 28px">
  <div style="font-family:'Arial Black',Arial,sans-serif;font-size:20px;letter-spacing:1px;color:#ffffff">HESEGO</div>
  <div style="font-size:12px;color:#BFE3E9;font-style:italic">Ingeniería S.A.S. · Gestión Humana</div>
</td></tr>
<tr><td style="height:6px;background:linear-gradient(90deg,${C.naranja},${C.tealVivo});background-color:${C.tealVivo}"></td></tr>
<tr><td style="padding:28px">
  <div style="font-size:11px;font-weight:bold;letter-spacing:2px;color:${C.tealProfundo};text-transform:uppercase">${esc(kicker)}</div>
  <h1 style="font-family:'Arial Black',Arial,sans-serif;font-size:24px;line-height:1.15;margin:6px 0 18px;color:${C.tinta};text-transform:uppercase">${esc(titulo)}</h1>
  ${cuerpo}
</td></tr>
<tr><td style="padding:18px 28px;background:${C.papel};border-top:1px solid ${C.linea};font-size:12px;color:${C.secundario}">
  <strong style="color:${C.tinta}">«Trabajamos de manera segura, confiable y diligente.»</strong><br>
  Este es un mensaje automático de Hesego Ingeniería S.A.S. Por favor no respondas a este correo.
</td></tr>
</table></td></tr></table></body></html>`;
}

function filaDato(etiqueta: string, valor: string) {
  return `<tr><td style="padding:8px 0;border-bottom:1px solid ${C.linea};font-size:12px;font-weight:bold;letter-spacing:1px;color:${C.secundario};text-transform:uppercase;width:38%;vertical-align:top">${esc(etiqueta)}</td>
<td style="padding:8px 0;border-bottom:1px solid ${C.linea};font-size:15px;color:${C.tinta}">${valor}</td></tr>`;
}

export interface DatosCita {
  nombre: string;
  correo: string;
  cedula: string;
  tipoExamen: string;
  cargo: string;
  sedeIps: string;
  direccion: string;
  telefonoIps?: string | null;
  ciudad: string;
  fechaCita: Date;
  horaCita: string;
  examenes: string[];
  indicaciones?: string | null;
}

export interface ResumenAlertas {
  destinatario: { nombre: string; email: string };
  alertas: { tipo: string; mensaje: string; severidad: string; persona?: string; cedula?: string }[];
  origen: string;
}

@Injectable()
export class CorreoService {
  private readonly log = new Logger('Correo');
  private transporter: Transporter | null = null;

  get habilitado() {
    return config.mail.enabled && !!config.mail.user && !!config.mail.password;
  }

  private tx(): Transporter {
    if (!this.transporter) {
      this.transporter = nodemailer.createTransport({
        host: config.mail.host,
        port: config.mail.port,
        secure: config.mail.secure,
        auth: { user: config.mail.user, pass: config.mail.password },
      });
    }
    return this.transporter;
  }

  /** Envía y devuelve true si salió; nunca lanza (el error se registra). */
  async enviar(para: string, asunto: string, html: string): Promise<{ ok: boolean; error?: string; omitido?: boolean }> {
    if (!this.habilitado) {
      this.log.warn(`Correo desactivado: no se envió "${asunto}" a ${para}`);
      return { ok: false, omitido: true };
    }
    try {
      await this.tx().sendMail({ from: `"Hesego Ingeniería · Gestión Humana" <${config.mail.from}>`, to: para, subject: asunto, html });
      return { ok: true };
    } catch (e) {
      const error = (e as Error).message;
      this.log.error(`Error enviando "${asunto}" a ${para}: ${error}`);
      return { ok: false, error };
    }
  }

  htmlCita(d: DatosCita): string {
    const primerNombre = d.nombre.split(' ')[0] ?? d.nombre;
    const examenes = d.examenes.length
      ? `<ul style="margin:6px 0 0;padding-left:18px">${d.examenes.map((e) => `<li style="margin:2px 0">${esc(e)}</li>`).join('')}</ul>`
      : 'Los que indique la IPS';
    const cuerpo = `
<p style="font-size:16px;line-height:1.6;margin:0 0 16px">Hola, <strong>${esc(primerNombre)}</strong>. Tienes programados tus exámenes médicos ocupacionales de <strong>${esc(d.tipoExamen.toLowerCase())}</strong>. Aquí están los datos de tu cita:</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 18px">
${filaDato('Fecha', `<strong>${esc(fechaLarga(d.fechaCita))}</strong>`)}
${filaDato('Hora', `<strong style="color:${C.naranjaProfundo}">${esc(horaLegible(d.horaCita))}</strong>`)}
${filaDato('Lugar', `${esc(d.sedeIps)}<br>${esc(d.direccion)}, ${esc(d.ciudad)}${d.telefonoIps ? `<br>Tel. ${esc(d.telefonoIps)}` : ''}`)}
${filaDato('Exámenes', examenes)}
${filaDato('Cargo', esc(d.cargo))}
${filaDato('Cédula', esc(d.cedula))}
</table>
${d.indicaciones ? `<div style="background:#FFF4EC;border-left:5px solid ${C.naranja};border-radius:8px;padding:14px 16px;margin:0 0 18px">
  <div style="font-size:11px;font-weight:bold;letter-spacing:2px;color:${C.naranjaProfundo};text-transform:uppercase">Indicaciones</div>
  <div style="font-size:15px;line-height:1.5;margin-top:4px">${esc(d.indicaciones).replace(/\n/g, '<br>')}</div></div>` : ''}
<p style="font-size:15px;line-height:1.6;margin:0 0 6px"><strong>Recuerda:</strong> llega 15 minutos antes y lleva tu documento de identidad original.</p>
<p style="font-size:15px;line-height:1.6;margin:0">Si no puedes asistir, avisa con tiempo a la persona de Hesego que te programó la cita.</p>`;
    return plantilla('Tu cita de exámenes médicos', 'Exámenes médicos ocupacionales', cuerpo);
  }

  async enviarCita(d: DatosCita) {
    return this.enviar(d.correo, `Tu cita de exámenes médicos: ${fechaLarga(d.fechaCita)}, ${horaLegible(d.horaCita)}`, this.htmlCita(d));
  }

  async enviarAccesoUsuario(nombre: string, email: string, temporal: string, restablecida: boolean): Promise<boolean> {
    const cuerpo = `
<p style="font-size:16px;line-height:1.6;margin:0 0 16px">Hola, <strong>${esc(nombre.split(' ')[0])}</strong>. ${restablecida ? 'Se restableció tu contraseña' : 'Se creó tu usuario'} en la plataforma de exámenes médicos ocupacionales.</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 18px">
${filaDato('Plataforma', `<a href="${esc(config.publicUrl)}" style="color:${C.tealProfundo}">${esc(config.publicUrl)}</a>`)}
${filaDato('Usuario', esc(email))}
${filaDato('Contraseña temporal', `<code style="font-size:16px;background:${C.papel};padding:2px 6px;border-radius:4px">${esc(temporal)}</code>`)}
</table>
<p style="font-size:15px;line-height:1.6;margin:0">Al ingresar, el sistema te pedirá cambiarla por una propia.</p>`;
    const r = await this.enviar(email, restablecida ? 'Tu contraseña fue restablecida' : 'Tu acceso a la plataforma de exámenes médicos', plantilla('Acceso a la plataforma', 'Exámenes médicos ocupacionales', cuerpo));
    return r.ok;
  }

  async enviarResumenAlertas(r: ResumenAlertas) {
    const color = (s: string) => (s === 'ALTA' ? '#C0392B' : s === 'MEDIA' ? C.naranjaProfundo : C.secundario);
    const filas = r.alertas.slice(0, 100).map((a) => `<tr>
<td style="padding:8px 6px;border-bottom:1px solid ${C.linea};font-size:11px;font-weight:bold;color:${color(a.severidad)};white-space:nowrap">${esc(a.severidad)}</td>
<td style="padding:8px 6px;border-bottom:1px solid ${C.linea};font-size:13px">${a.persona ? `<strong>${esc(a.persona)}</strong>${a.cedula ? ` · CC ${esc(a.cedula)}` : ''}<br>` : ''}${esc(a.mensaje)}</td></tr>`).join('');
    const cuerpo = `
<p style="font-size:16px;line-height:1.6;margin:0 0 16px">Hola, <strong>${esc(r.destinatario.nombre.split(' ')[0])}</strong>. ${esc(r.origen)} generó <strong>${r.alertas.length}</strong> alerta${r.alertas.length === 1 ? '' : 's'} que requieren revisión.</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 18px">${filas}</table>
${r.alertas.length > 100 ? `<p style="font-size:13px;color:${C.secundario}">Se muestran las primeras 100.</p>` : ''}
<p style="margin:18px 0 0"><a href="${esc(config.publicUrl)}/alertas" style="display:inline-block;background:${C.tealProfundo};color:#ffffff;text-decoration:none;font-weight:bold;padding:12px 22px;border-radius:10px">Revisar alertas</a></p>`;
    return this.enviar(r.destinatario.email, `Alertas de cruce de exámenes médicos (${r.alertas.length})`, plantilla('Alertas por revisar', 'Cruce con la IPS', cuerpo));
  }
}

@Global()
@Module({ providers: [CorreoService], exports: [CorreoService] })
export class CorreoModule {}
