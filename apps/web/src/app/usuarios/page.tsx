'use client';
import { useState } from 'react';
import { KeyRound, Pencil, Power, UserPlus } from 'lucide-react';
import { api } from '@/lib/api';
import { useDatos } from '@/lib/usar';
import { useSesion } from '@/lib/sesion';
import type { Rol } from '@/lib/tipos';
import { ROL, fechaHora } from '@/lib/formato';
import { Aviso, Campo, Cargando, Encabezado, Modal, Tarjeta, useToast } from '@/components/ui';

interface U { id: string; nombre: string; email: string; rol: Rol; activo: boolean; debeCambiarPassword: boolean; bloqueadoHasta: string | null; ultimoAcceso: string | null; createdAt: string }

const DESCRIPCION_ROL: Record<Rol, string> = {
  SUPER_ADMIN: 'Crea usuarios, ve la auditoría, exporta datos y tiene todos los permisos del administrador.',
  ADMIN: 'Importa el informe de la IPS, cruza, resuelve alertas, registra resultados, administra catálogos y elimina registros.',
  USUARIO: 'Registra envíos a exámenes (formulario o plantilla) y ve solo sus propios registros. Puede editar, no eliminar.',
};

export default function Usuarios() {
  const { usuario: yo } = useSesion();
  const toast = useToast();
  const { datos, cargando, recargar } = useDatos<U[]>('/usuarios');
  const [crear, setCrear] = useState(false);
  const [nuevo, setNuevo] = useState({ nombre: '', email: '', rol: 'USUARIO' as Rol });
  const [editar, setEditar] = useState<U | null>(null);
  const [credencial, setCredencial] = useState<{ email: string; password: string; correoEnviado: boolean } | null>(null);

  async function guardarNuevo(e: React.FormEvent) {
    e.preventDefault();
    try {
      const r = await api<{ usuario: U; passwordTemporal: string; correoEnviado: boolean }>('/usuarios', { method: 'POST', json: nuevo });
      setCrear(false); setNuevo({ nombre: '', email: '', rol: 'USUARIO' });
      setCredencial({ email: r.usuario.email, password: r.passwordTemporal, correoEnviado: r.correoEnviado });
      void recargar();
    } catch (err) { toast('error', (err as Error).message); }
  }
  async function actualizar(id: string, cambios: Partial<U>) {
    try { await api(`/usuarios/${id}`, { method: 'PATCH', json: cambios }); toast('exito', 'Usuario actualizado'); setEditar(null); void recargar(); }
    catch (err) { toast('error', (err as Error).message); }
  }
  async function restablecer(u: U) {
    try {
      const r = await api<{ passwordTemporal: string; correoEnviado: boolean }>(`/usuarios/${u.id}/restablecer-password`, { method: 'POST' });
      setCredencial({ email: u.email, password: r.passwordTemporal, correoEnviado: r.correoEnviado });
      void recargar();
    } catch (err) { toast('error', (err as Error).message); }
  }

  return (
    <>
      <Encabezado kicker="Administración" titulo={<>Usuarios <span className="text-teal">y permisos</span></>} descripcion="Cada usuario recibe una contraseña temporal y debe cambiarla al primer ingreso. Los usuarios no se borran: se desactivan.">
        <button className="btn btn-accion" onClick={() => setCrear(true)}><UserPlus className="size-4" />Nuevo usuario</button>
      </Encabezado>

      <div className="mb-6 grid gap-4 md:grid-cols-3">
        {(Object.keys(DESCRIPCION_ROL) as Rol[]).map((r) => (
          <Tarjeta key={r} acento={r === 'USUARIO' ? 'naranja' : 'teal'} className="p-5">
            <div className="flex items-center justify-between"><div className="titular text-lg">{ROL[r]}</div><span className="cifra text-3xl text-teal">{datos?.filter((u) => u.rol === r && u.activo).length ?? 0}</span></div>
            <p className="mt-2 text-sm text-sec">{DESCRIPCION_ROL[r]}</p>
          </Tarjeta>
        ))}
      </div>

      <Tarjeta className="overflow-hidden">
        {cargando && !datos ? <Cargando /> : (
          <div className="overflow-x-auto">
            <table className="tabla">
              <thead><tr><th>Usuario</th><th>Rol</th><th>Estado</th><th>Último acceso</th><th /></tr></thead>
              <tbody>
                {datos?.map((u) => (
                  <tr key={u.id} className={u.activo ? '' : 'opacity-55'}>
                    <td><div className="font-semibold">{u.nombre}{u.id === yo?.id && <span className="ml-2 text-xs text-meta">(tú)</span>}</div><div className="text-xs text-meta">{u.email}</div></td>
                    <td><span className={u.rol === 'USUARIO' ? 'chip' : 'chip chip-teal'}>{ROL[u.rol]}</span></td>
                    <td className="flex flex-wrap gap-1">
                      <span className={u.activo ? 'chip chip-verde' : 'chip'}>{u.activo ? 'Activo' : 'Inactivo'}</span>
                      {u.debeCambiarPassword && <span className="chip chip-naranja">Clave temporal</span>}
                      {u.bloqueadoHasta && new Date(u.bloqueadoHasta) > new Date() && <span className="chip chip-rojo">Bloqueado</span>}
                    </td>
                    <td className="text-sm">{fechaHora(u.ultimoAcceso)}</td>
                    <td className="whitespace-nowrap text-right">
                      <button className="btn btn-fantasma btn-sm" onClick={() => setEditar(u)} aria-label="Editar"><Pencil className="size-4" /></button>
                      <button className="btn btn-fantasma btn-sm" onClick={() => restablecer(u)} title="Restablecer contraseña"><KeyRound className="size-4" /></button>
                      {u.id !== yo?.id && <button className="btn btn-fantasma btn-sm" onClick={() => actualizar(u.id, { activo: !u.activo })} title={u.activo ? 'Desactivar' : 'Activar'}><Power className="size-4" /></button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Tarjeta>

      <Modal abierto={crear} onCerrar={() => setCrear(false)} kicker="Nuevo usuario" titulo="Crear acceso">
        <form onSubmit={guardarNuevo} className="flex flex-col gap-3">
          <Campo etiqueta="Nombre completo" requerido><input className="entrada" required value={nuevo.nombre} onChange={(e) => setNuevo({ ...nuevo, nombre: e.target.value })} /></Campo>
          <Campo etiqueta="Correo" requerido><input className="entrada" type="email" required value={nuevo.email} onChange={(e) => setNuevo({ ...nuevo, email: e.target.value })} /></Campo>
          <Campo etiqueta="Rol" requerido ayuda={DESCRIPCION_ROL[nuevo.rol]}>
            <select className="entrada" value={nuevo.rol} onChange={(e) => setNuevo({ ...nuevo, rol: e.target.value as Rol })}>
              {(Object.keys(ROL) as Rol[]).map((r) => <option key={r} value={r}>{ROL[r]}</option>)}
            </select>
          </Campo>
          <div className="mt-2 flex justify-end gap-2"><button type="button" className="btn btn-secundario" onClick={() => setCrear(false)}>Cancelar</button><button className="btn btn-primario">Crear usuario</button></div>
        </form>
      </Modal>

      <Modal abierto={!!editar} onCerrar={() => setEditar(null)} kicker="Editar usuario" titulo={editar?.nombre ?? ''}>
        {editar && <EditarUsuario u={editar} esYo={editar.id === yo?.id} onGuardar={(c) => actualizar(editar.id, c)} onCancelar={() => setEditar(null)} />}
      </Modal>

      <Modal abierto={!!credencial} onCerrar={() => setCredencial(null)} kicker="Contraseña temporal" titulo="Entrega el acceso">
        {credencial && (
          <div className="flex flex-col gap-4">
            <Aviso tipo={credencial.correoEnviado ? 'exito' : 'alerta'}>{credencial.correoEnviado ? `Se envió un correo a ${credencial.email} con los datos de acceso.` : 'No se pudo enviar el correo (o está desactivado). Entrega estos datos por un canal seguro.'}</Aviso>
            <div className="rounded-xl bg-papel p-4 text-sm">
              <div className="etiqueta">Usuario</div><div className="mb-2 font-semibold">{credencial.email}</div>
              <div className="etiqueta">Contraseña temporal</div><code className="cifra text-2xl tracking-wider text-teal">{credencial.password}</code>
            </div>
            <p className="text-xs text-meta">Esta contraseña no se volverá a mostrar. El usuario deberá cambiarla al ingresar.</p>
            <button className="btn btn-primario" onClick={() => setCredencial(null)}>Listo</button>
          </div>
        )}
      </Modal>
    </>
  );
}

function EditarUsuario({ u, esYo, onGuardar, onCancelar }: { u: U; esYo: boolean; onGuardar: (c: Partial<U>) => void; onCancelar: () => void }) {
  const [nombre, setNombre] = useState(u.nombre);
  const [rol, setRol] = useState<Rol>(u.rol);
  return (
    <div className="flex flex-col gap-3">
      <Campo etiqueta="Nombre"><input className="entrada" value={nombre} onChange={(e) => setNombre(e.target.value)} /></Campo>
      <Campo etiqueta="Rol" ayuda={esYo ? 'No puedes quitarte el rol de super admin' : DESCRIPCION_ROL[rol]}>
        <select className="entrada" value={rol} disabled={esYo} onChange={(e) => setRol(e.target.value as Rol)}>
          {(Object.keys(ROL) as Rol[]).map((r) => <option key={r} value={r}>{ROL[r]}</option>)}
        </select>
      </Campo>
      <div className="mt-2 flex justify-end gap-2"><button className="btn btn-secundario" onClick={onCancelar}>Cancelar</button><button className="btn btn-primario" onClick={() => onGuardar({ nombre, rol })}>Guardar</button></div>
    </div>
  );
}
