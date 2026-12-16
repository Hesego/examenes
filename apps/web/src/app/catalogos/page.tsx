'use client';
import { useState } from 'react';
import { Pencil, Plus, Power } from 'lucide-react';
import { api } from '@/lib/api';
import { useDatos } from '@/lib/usar';
import type { ItemCatalogo, SedeIps } from '@/lib/tipos';
import { pesos } from '@/lib/formato';
import { Aviso, Campo, Cargando, Encabezado, Modal, Tarjeta, Vacio, useToast } from '@/components/ui';

interface Tarifa { id: string; valor: number; activo: boolean; examen: ItemCatalogo; ciudad: ItemCatalogo; examenId: string; ciudadId: string }

const SIMPLES = [
  { clave: 'sedes-contrato', titulo: 'Sedes-contrato', campos: [{ k: 'codigo', t: 'Centro de costo', ayuda: 'Código numérico que la IPS escribe en la columna Empresa (ej. 620)' }, { k: 'nombre', t: 'Nombre', ayuda: 'Ej. Ctto 2258 Mantenimiento Espinal' }] },
  { clave: 'cargos', titulo: 'Cargos', campos: [{ k: 'nombre', t: 'Nombre del cargo' }] },
  { clave: 'ciudades', titulo: 'Ciudades', campos: [{ k: 'nombre', t: 'Ciudad', ayuda: 'Escríbala como la reporta la IPS (ej. Ibagué)' }] },
  { clave: 'tipos-examen', titulo: 'Tipos de examen', campos: [{ k: 'nombre', t: 'Tipo', ayuda: 'Como lo reporta la IPS: Ingreso, Egreso, Cambio de Ocupación…' }] },
  { clave: 'examenes', titulo: 'Exámenes', campos: [{ k: 'nombre', t: 'Examen', ayuda: 'Igual al título de la columna del informe de la IPS' }] },
] as const;
type Pestana = (typeof SIMPLES)[number]['clave'] | 'sedes-ips' | 'tarifas';

export default function Catalogos() {
  const [pestana, setPestana] = useState<Pestana>('sedes-contrato');
  const tabs: { k: Pestana; t: string }[] = [...SIMPLES.map((s) => ({ k: s.clave as Pestana, t: s.titulo })), { k: 'sedes-ips', t: 'Sedes IPS' }, { k: 'tarifas', t: 'Tarifas' }];
  const simple = SIMPLES.find((s) => s.clave === pestana);
  return (
    <>
      <Encabezado kicker="Administración" titulo={<>Catálogos <span className="text-teal">de la plataforma</span></>}
        descripcion="Alimentan las listas del formulario y de la plantilla. Para que el cruce funcione, los nombres de exámenes, tipos de examen y ciudades deben escribirse como los reporta la IPS. Los registros no se borran: se desactivan." />
      <div className="mb-5 flex flex-wrap gap-2">
        {tabs.map((t) => <button key={t.k} className={`btn btn-sm ${pestana === t.k ? 'btn-primario' : 'btn-secundario'}`} onClick={() => setPestana(t.k)}>{t.t}</button>)}
      </div>
      {simple && <CatalogoSimple key={simple.clave} def={simple} />}
      {pestana === 'sedes-ips' && <SedesIps />}
      {pestana === 'tarifas' && <Tarifas />}
    </>
  );
}

function CatalogoSimple({ def }: { def: (typeof SIMPLES)[number] }) {
  const toast = useToast();
  const { datos, cargando, recargar } = useDatos<(ItemCatalogo & Record<string, string | boolean>)[]>(`/catalogos/${def.clave}?todos=1`);
  const vacio = Object.fromEntries(def.campos.map((c) => [c.k, ''])) as Record<string, string>;
  const [nuevo, setNuevo] = useState<Record<string, string>>(vacio);
  const [editar, setEditar] = useState<(ItemCatalogo & Record<string, string | boolean>) | null>(null);
  const [valEditar, setValEditar] = useState<Record<string, string>>({});
  const [filtro, setFiltro] = useState('');

  async function crear(e: React.FormEvent) {
    e.preventDefault();
    try { await api(`/catalogos/${def.clave}`, { method: 'POST', json: nuevo }); setNuevo(vacio); toast('exito', 'Registro creado'); void recargar(); }
    catch (err) { toast('error', (err as Error).message); }
  }
  async function guardar(id: string, cambios: Record<string, unknown>) {
    try { await api(`/catalogos/${def.clave}/${id}`, { method: 'PATCH', json: cambios }); toast('exito', 'Cambios guardados'); setEditar(null); void recargar(); }
    catch (err) { toast('error', (err as Error).message); }
  }
  const lista = (datos ?? []).filter((d) => !filtro || def.campos.some((c) => String(d[c.k] ?? '').toLowerCase().includes(filtro.toLowerCase())));

  return (
    <div className="grid gap-6 lg:grid-cols-[360px_1fr]">
      <Tarjeta acento="naranja" className="h-fit p-6">
        <div className="kicker">Nuevo</div>
        <h2 className="titular mb-4 text-xl">{def.titulo}</h2>
        <form onSubmit={crear} className="flex flex-col gap-3">
          {def.campos.map((c) => (
            <Campo key={c.k} etiqueta={c.t} ayuda={'ayuda' in c ? c.ayuda : undefined} requerido>
              <input className="entrada" required value={nuevo[c.k]} onChange={(e) => setNuevo({ ...nuevo, [c.k]: e.target.value })} />
            </Campo>
          ))}
          <button className="btn btn-accion mt-1"><Plus className="size-4" />Agregar</button>
        </form>
      </Tarjeta>
      <Tarjeta className="overflow-hidden">
        <div className="flex items-center justify-between gap-3 p-4">
          <input className="entrada max-w-xs" placeholder="Filtrar…" value={filtro} onChange={(e) => setFiltro(e.target.value)} />
          <span className="text-sm text-meta">{datos?.filter((d) => d.activo).length ?? 0} activos</span>
        </div>
        {cargando && !datos ? <Cargando /> : !lista.length ? <Vacio titulo="Sin registros">Agregue el primero con el formulario.</Vacio> : (
          <div className="max-h-[620px] overflow-auto">
            <table className="tabla">
              <thead><tr>{def.campos.map((c) => <th key={c.k}>{c.t}</th>)}<th>Estado</th><th /></tr></thead>
              <tbody>
                {lista.map((d) => (
                  <tr key={d.id} className={d.activo ? '' : 'opacity-55'}>
                    {def.campos.map((c) => <td key={c.k} className={c.k === 'codigo' ? 'font-bold' : ''}>{String(d[c.k] ?? '')}</td>)}
                    <td><span className={d.activo ? 'chip chip-verde' : 'chip'}>{d.activo ? 'Activo' : 'Inactivo'}</span></td>
                    <td className="whitespace-nowrap text-right">
                      <button className="btn btn-fantasma btn-sm" onClick={() => { setEditar(d); setValEditar(Object.fromEntries(def.campos.map((c) => [c.k, String(d[c.k] ?? '')]))); }} aria-label="Editar"><Pencil className="size-4" /></button>
                      <button className="btn btn-fantasma btn-sm" onClick={() => guardar(d.id, { activo: !d.activo })} title={d.activo ? 'Desactivar' : 'Activar'}><Power className="size-4" /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Tarjeta>
      <Modal abierto={!!editar} onCerrar={() => setEditar(null)} kicker={def.titulo} titulo="Editar registro">
        <div className="flex flex-col gap-3">
          {def.campos.map((c) => (
            <Campo key={c.k} etiqueta={c.t}><input className="entrada" value={valEditar[c.k] ?? ''} onChange={(e) => setValEditar({ ...valEditar, [c.k]: e.target.value })} /></Campo>
          ))}
          <Aviso tipo="alerta">Cambiar el nombre afecta el cruce con la IPS y las plantillas ya descargadas.</Aviso>
          <div className="flex justify-end gap-2"><button className="btn btn-secundario" onClick={() => setEditar(null)}>Cancelar</button><button className="btn btn-primario" onClick={() => editar && guardar(editar.id, valEditar)}>Guardar</button></div>
        </div>
      </Modal>
    </div>
  );
}

function SedesIps() {
  const toast = useToast();
  const { datos, recargar } = useDatos<SedeIps[]>('/catalogos/sedes-ips?todos=1');
  const { datos: ciudades } = useDatos<ItemCatalogo[]>('/catalogos/ciudades');
  const vacio = { nombre: '', direccion: '', telefono: '', ciudadId: '' };
  const [v, setV] = useState(vacio);
  const [editId, setEditId] = useState<string | null>(null);

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    try {
      await api(editId ? `/catalogos/sedes-ips/${editId}` : '/catalogos/sedes-ips', { method: editId ? 'PATCH' : 'POST', json: v });
      toast('exito', editId ? 'Sede actualizada' : 'Sede creada'); setV(vacio); setEditId(null); void recargar();
    } catch (err) { toast('error', (err as Error).message); }
  }
  async function alternar(s: SedeIps) {
    try { await api(`/catalogos/sedes-ips/${s.id}`, { method: 'PATCH', json: { activo: !s.activo } }); void recargar(); } catch (err) { toast('error', (err as Error).message); }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[380px_1fr]">
      <Tarjeta acento="naranja" className="h-fit p-6">
        <div className="kicker">{editId ? 'Editar' : 'Nueva'}</div>
        <h2 className="titular mb-4 text-xl">Sede de la IPS</h2>
        {!ciudades?.length && <div className="mb-3"><Aviso tipo="alerta">Primero cree al menos una ciudad.</Aviso></div>}
        <form onSubmit={guardar} className="flex flex-col gap-3">
          <Campo etiqueta="Nombre" requerido ayuda="Ej. IPS Salud Ocupacional - Sede Centro"><input className="entrada" required value={v.nombre} onChange={(e) => setV({ ...v, nombre: e.target.value })} /></Campo>
          <Campo etiqueta="Ciudad" requerido>
            <select className="entrada" required value={v.ciudadId} onChange={(e) => setV({ ...v, ciudadId: e.target.value })}>
              <option value="">Seleccione…</option>{ciudades?.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
            </select>
          </Campo>
          <Campo etiqueta="Dirección" requerido><input className="entrada" required value={v.direccion} onChange={(e) => setV({ ...v, direccion: e.target.value })} /></Campo>
          <Campo etiqueta="Teléfono"><input className="entrada" value={v.telefono} onChange={(e) => setV({ ...v, telefono: e.target.value })} /></Campo>
          <div className="flex gap-2">
            {editId && <button type="button" className="btn btn-secundario flex-1" onClick={() => { setEditId(null); setV(vacio); }}>Cancelar</button>}
            <button className="btn btn-accion flex-1"><Plus className="size-4" />{editId ? 'Guardar' : 'Agregar'}</button>
          </div>
        </form>
      </Tarjeta>
      <Tarjeta className="overflow-hidden">
        {!datos?.length ? <Vacio titulo="Sin sedes">Las sedes de la IPS son el lugar de la cita que recibe el trabajador por correo.</Vacio> : (
          <table className="tabla">
            <thead><tr><th>Sede</th><th>Ciudad</th><th>Dirección</th><th>Teléfono</th><th>Estado</th><th /></tr></thead>
            <tbody>
              {datos.map((s) => (
                <tr key={s.id} className={s.activo ? '' : 'opacity-55'}>
                  <td className="font-semibold">{s.nombre}</td><td>{s.ciudad.nombre}</td><td>{s.direccion}</td><td>{s.telefono ?? '—'}</td>
                  <td><span className={s.activo ? 'chip chip-verde' : 'chip'}>{s.activo ? 'Activa' : 'Inactiva'}</span></td>
                  <td className="whitespace-nowrap text-right">
                    <button className="btn btn-fantasma btn-sm" onClick={() => { setEditId(s.id); setV({ nombre: s.nombre, direccion: s.direccion, telefono: s.telefono ?? '', ciudadId: s.ciudadId }); }} aria-label="Editar"><Pencil className="size-4" /></button>
                    <button className="btn btn-fantasma btn-sm" onClick={() => alternar(s)} title={s.activo ? 'Desactivar' : 'Activar'}><Power className="size-4" /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Tarjeta>
    </div>
  );
}

function Tarifas() {
  const toast = useToast();
  const { datos, recargar } = useDatos<Tarifa[]>('/catalogos/tarifas');
  const { datos: examenes } = useDatos<ItemCatalogo[]>('/catalogos/examenes');
  const { datos: ciudades } = useDatos<ItemCatalogo[]>('/catalogos/ciudades');
  const [v, setV] = useState({ examenId: '', ciudadId: '', valor: '' });

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    try { await api('/catalogos/tarifas', { method: 'POST', json: { ...v, valor: Number(v.valor) } }); toast('exito', 'Tarifa guardada'); setV({ ...v, valor: '' }); void recargar(); }
    catch (err) { toast('error', (err as Error).message); }
  }
  async function alternar(t: Tarifa) {
    try { await api('/catalogos/tarifas', { method: 'POST', json: { examenId: t.examenId, ciudadId: t.ciudadId, valor: t.valor, activo: !t.activo } }); void recargar(); } catch (err) { toast('error', (err as Error).message); }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[380px_1fr]">
      <Tarjeta acento="naranja" className="h-fit p-6">
        <div className="kicker">Valor pactado</div>
        <h2 className="titular mb-2 text-xl">Tarifa por ciudad</h2>
        <p className="mb-4 text-sm text-sec">Si el informe de la IPS cobra un valor distinto para ese examen en esa ciudad, se genera una alerta. Sin tarifa, esa validación se omite.</p>
        <form onSubmit={guardar} className="flex flex-col gap-3">
          <Campo etiqueta="Examen" requerido><select className="entrada" required value={v.examenId} onChange={(e) => setV({ ...v, examenId: e.target.value })}><option value="">Seleccione…</option>{examenes?.map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}</select></Campo>
          <Campo etiqueta="Ciudad" requerido><select className="entrada" required value={v.ciudadId} onChange={(e) => setV({ ...v, ciudadId: e.target.value })}><option value="">Seleccione…</option>{ciudades?.map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}</select></Campo>
          <Campo etiqueta="Valor (COP)" requerido ayuda="Si ya existe para ese examen y ciudad, se actualiza"><input className="entrada" inputMode="numeric" required value={v.valor} onChange={(e) => setV({ ...v, valor: e.target.value.replace(/\D/g, '') })} /></Campo>
          <button className="btn btn-accion"><Plus className="size-4" />Guardar tarifa</button>
        </form>
      </Tarjeta>
      <Tarjeta className="overflow-hidden">
        {!datos?.length ? <Vacio titulo="Sin tarifas" /> : (
          <div className="max-h-[620px] overflow-auto">
            <table className="tabla">
              <thead><tr><th>Ciudad</th><th>Examen</th><th>Valor</th><th>Estado</th><th /></tr></thead>
              <tbody>
                {datos.map((t) => (
                  <tr key={t.id} className={t.activo ? '' : 'opacity-55'}>
                    <td>{t.ciudad.nombre}</td><td>{t.examen.nombre}</td><td className="font-semibold">{pesos(t.valor)}</td>
                    <td><span className={t.activo ? 'chip chip-verde' : 'chip'}>{t.activo ? 'Activa' : 'Inactiva'}</span></td>
                    <td className="text-right">
                      <button className="btn btn-fantasma btn-sm" onClick={() => setV({ examenId: t.examenId, ciudadId: t.ciudadId, valor: String(t.valor) })} aria-label="Editar"><Pencil className="size-4" /></button>
                      <button className="btn btn-fantasma btn-sm" onClick={() => alternar(t)} title={t.activo ? 'Desactivar' : 'Activar'}><Power className="size-4" /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Tarjeta>
    </div>
  );
}
