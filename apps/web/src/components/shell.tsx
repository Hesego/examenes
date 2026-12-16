'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import {
  Bell, ClipboardList, Database, FileDown, FileSpreadsheet, FileUp, GitCompareArrows, LayoutDashboard, LogOut,
  Menu, ShieldCheck, Stethoscope, UserCog, UserRoundCheck, X,
} from 'lucide-react';
import { useSesion } from '@/lib/sesion';
import { api } from '@/lib/api';
import { ROL } from '@/lib/formato';
import type { Rol } from '@/lib/tipos';
import { Cargando } from './ui';

interface Item { href: string; texto: string; icono: React.ElementType; roles?: Rol[] }
const SECCIONES: { titulo: string; items: Item[] }[] = [
  {
    titulo: 'Registro',
    items: [
      { href: '/', texto: 'Inicio', icono: LayoutDashboard },
      { href: '/solicitudes/nueva', texto: 'Registrar envío', icono: Stethoscope },
      { href: '/solicitudes', texto: 'Registros', icono: ClipboardList },
      { href: '/carga-masiva', texto: 'Carga masiva', icono: FileUp },
    ],
  },
  {
    titulo: 'Cruce con la IPS',
    items: [
      { href: '/alertas', texto: 'Alertas', icono: Bell },
      { href: '/ips', texto: 'Informes IPS', icono: GitCompareArrows, roles: ['ADMIN', 'SUPER_ADMIN'] },
      { href: '/resultados', texto: 'Resultados', icono: UserRoundCheck, roles: ['ADMIN', 'SUPER_ADMIN'] },
    ],
  },
  {
    titulo: 'Administración',
    items: [
      { href: '/catalogos', texto: 'Catálogos', icono: Database, roles: ['ADMIN', 'SUPER_ADMIN'] },
      { href: '/usuarios', texto: 'Usuarios', icono: UserCog, roles: ['SUPER_ADMIN'] },
      { href: '/auditoria', texto: 'Auditoría', icono: ShieldCheck, roles: ['SUPER_ADMIN'] },
      { href: '/exportar', texto: 'Exportar datos', icono: FileDown, roles: ['SUPER_ADMIN'] },
    ],
  },
];

const activo = (ruta: string, href: string) => (href === '/' ? ruta === '/' : href === '/solicitudes' ? ruta === '/solicitudes' || (/^\/solicitudes\/(?!nueva)/.test(ruta)) : ruta.startsWith(href));

export function Shell({ children }: { children: React.ReactNode }) {
  const { usuario, cargando, salir } = useSesion();
  const ruta = usePathname();
  const [abierto, setAbierto] = useState(false);
  const [alertas, setAlertas] = useState(0);

  useEffect(() => setAbierto(false), [ruta]);
  useEffect(() => {
    if (!usuario || usuario.debeCambiarPassword) return;
    api<Record<string, number>>('/alertas/conteo').then((c) => setAlertas(Object.values(c).reduce((a, b) => a + b, 0))).catch(() => undefined);
  }, [usuario, ruta]);

  if (ruta === '/login' || ruta === '/cambiar-password') return <>{children}</>;
  if (cargando || !usuario) return <div className="grid min-h-screen place-items-center"><Cargando /></div>;

  const nav = (
    <nav className="flex h-full flex-col bg-gradient-to-b from-navy to-navy-2 text-texto-navy">
      <div className="px-6 pb-5 pt-7">
        {/* Espacio reservado para el logo maestro (versión blanca) cuando Comunicaciones lo entregue */}
        <div className="font-[family-name:var(--font-etiqueta)] text-[0.7rem] font-bold uppercase tracking-[0.22em] text-kicker-navy">Hesego Ingeniería S.A.S.</div>
        <div className="titular mt-1 text-[1.65rem] text-white">Exámenes<br />médicos</div>
        <div className="mt-3 h-1.5 w-24 rounded-full bg-gradient-to-r from-naranja to-teal-vivo" />
      </div>
      <div className="flex-1 overflow-y-auto px-3 pb-4">
        {SECCIONES.map((s) => {
          const items = s.items.filter((i) => !i.roles || i.roles.includes(usuario.rol));
          if (!items.length) return null;
          return (
            <div key={s.titulo} className="mt-4">
              <div className="px-3 pb-1.5 font-[family-name:var(--font-etiqueta)] text-[0.68rem] font-bold uppercase tracking-[0.2em] text-kicker-navy/80">{s.titulo}</div>
              {items.map((i) => {
                const on = activo(ruta, i.href);
                const Icono = i.icono;
                return (
                  <Link key={i.href} href={i.href}
                    className={`mb-0.5 flex items-center gap-3 rounded-xl px-3 py-2.5 text-[0.95rem] transition ${on ? 'bg-white/14 font-semibold text-white shadow-[inset_3px_0_0_var(--color-naranja)]' : 'text-texto-navy/85 hover:bg-white/8 hover:text-white'}`}>
                    <Icono className="size-[18px]" strokeWidth={2} />
                    <span className="flex-1">{i.texto}</span>
                    {i.href === '/alertas' && alertas > 0 && <span className="rounded-full bg-naranja px-2 py-0.5 text-xs font-bold text-white">{alertas}</span>}
                  </Link>
                );
              })}
            </div>
          );
        })}
      </div>
      <div className="border-t border-white/10 px-5 py-4">
        <div className="truncate text-sm font-semibold text-white">{usuario.nombre}</div>
        <div className="truncate text-xs text-texto-navy/70">{usuario.email}</div>
        <div className="mt-2 flex items-center justify-between">
          <span className="rounded-full border border-white/25 px-2.5 py-0.5 font-[family-name:var(--font-etiqueta)] text-[0.68rem] font-bold uppercase tracking-[0.14em] text-kicker-navy">{ROL[usuario.rol]}</span>
          <button onClick={() => void salir()} className="flex items-center gap-1.5 rounded-lg px-2 py-1 text-sm text-texto-navy/85 hover:bg-white/10 hover:text-white">
            <LogOut className="size-4" />Salir
          </button>
        </div>
      </div>
    </nav>
  );

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[268px_1fr]">
      <aside className="sticky top-0 hidden h-screen lg:block">{nav}</aside>
      {abierto && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-navy-2/60" onClick={() => setAbierto(false)} />
          <div className="absolute inset-y-0 left-0 w-[280px]">{nav}</div>
        </div>
      )}
      <div className="min-w-0">
        <div className="sticky top-0 z-30 flex items-center justify-between border-b border-linea bg-white/90 px-4 py-3 backdrop-blur lg:hidden">
          <button className="btn btn-secundario btn-sm" onClick={() => setAbierto((x) => !x)} aria-label="Menú">{abierto ? <X className="size-5" /> : <Menu className="size-5" />}</button>
          <span className="titular text-lg">Exámenes médicos</span>
          <FileSpreadsheet className="size-5 text-teal" />
        </div>
        <main className="mx-auto max-w-[1400px] px-4 py-8 sm:px-8">{children}</main>
      </div>
    </div>
  );
}
