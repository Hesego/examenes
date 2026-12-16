'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api';

/** Carga datos de la API con estado de carga/error y función para recargar. */
export function useDatos<T>(ruta: string | null) {
  const [datos, setDatos] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(true);
  const vigente = useRef(0);
  const recargar = useCallback(async () => {
    if (!ruta) return;
    const id = ++vigente.current;
    setCargando(true);
    try {
      const d = await api<T>(ruta);
      if (id === vigente.current) { setDatos(d); setError(null); }
    } catch (e) {
      if (id === vigente.current) setError((e as Error).message);
    } finally {
      if (id === vigente.current) setCargando(false);
    }
  }, [ruta]);
  useEffect(() => { void recargar(); }, [recargar]);
  return { datos, error, cargando, recargar, setDatos };
}
