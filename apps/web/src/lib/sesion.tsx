'use client';
import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { api } from './api';
import type { Usuario } from './tipos';

interface Ctx {
  usuario: Usuario | null;
  cargando: boolean;
  recargar: () => Promise<void>;
  salir: () => Promise<void>;
  esAdmin: boolean;
  esSuper: boolean;
}
const SesionCtx = createContext<Ctx>(null as unknown as Ctx);

export function SesionProvider({ children }: { children: React.ReactNode }) {
  const [usuario, setUsuario] = useState<Usuario | null>(null);
  const [cargando, setCargando] = useState(true);
  const router = useRouter();
  const ruta = usePathname();

  const recargar = useCallback(async () => {
    try {
      setUsuario(await api<Usuario>('/auth/me'));
    } catch {
      setUsuario(null);
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => { void recargar(); }, [recargar]);

  useEffect(() => {
    if (cargando) return;
    if (!usuario && ruta !== '/login') router.replace(`/login?volver=${encodeURIComponent(ruta)}`);
    else if (usuario?.debeCambiarPassword && ruta !== '/cambiar-password') router.replace('/cambiar-password');
  }, [cargando, usuario, ruta, router]);

  const salir = useCallback(async () => {
    await api('/auth/logout', { method: 'POST' }).catch(() => undefined);
    setUsuario(null);
    router.replace('/login');
  }, [router]);

  const esAdmin = usuario?.rol === 'ADMIN' || usuario?.rol === 'SUPER_ADMIN';
  return (
    <SesionCtx.Provider value={{ usuario, cargando, recargar, salir, esAdmin, esSuper: usuario?.rol === 'SUPER_ADMIN' }}>
      {children}
    </SesionCtx.Provider>
  );
}

export const useSesion = () => useContext(SesionCtx);
