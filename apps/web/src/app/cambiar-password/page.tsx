'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { KeyRound, Loader2 } from 'lucide-react';
import { api } from '@/lib/api';
import { useSesion } from '@/lib/sesion';
import { Aviso, Campo } from '@/components/ui';

export default function CambiarPassword() {
  const { usuario, recargar, salir } = useSesion();
  const router = useRouter();
  const [actual, setActual] = useState('');
  const [nueva, setNueva] = useState('');
  const [confirmar, setConfirmar] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  const reglas = [
    { ok: nueva.length >= 10, texto: 'Al menos 10 caracteres' },
    { ok: /[A-Z]/.test(nueva) && /[a-z]/.test(nueva), texto: 'Mayúsculas y minúsculas' },
    { ok: /\d/.test(nueva), texto: 'Al menos un número' },
    { ok: !!nueva && nueva === confirmar, texto: 'Las dos contraseñas coinciden' },
  ];

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!reglas.every((r) => r.ok)) { setError('La nueva contraseña no cumple los requisitos'); return; }
    setEnviando(true);
    try {
      await api('/auth/cambiar-password', { method: 'POST', json: { actual, nueva } });
      await recargar();
      router.replace('/');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center p-6">
      <form onSubmit={guardar} className="tarjeta tarjeta-acento-naranja w-full max-w-md p-8">
        <div className="kicker">{usuario?.debeCambiarPassword ? 'Primer ingreso' : 'Seguridad'}</div>
        <h1 className="titular mt-1 text-4xl">Cambia tu contraseña</h1>
        <div className="regla mt-3" />
        <p className="mt-4 text-sec">{usuario?.debeCambiarPassword ? 'Por seguridad, reemplaza la contraseña temporal por una propia antes de continuar.' : 'Elige una contraseña nueva.'}</p>
        <div className="mt-6 flex flex-col gap-4">
          <Campo etiqueta="Contraseña actual o temporal">
            <input className="entrada" type="password" autoComplete="current-password" required value={actual} onChange={(e) => setActual(e.target.value)} />
          </Campo>
          <Campo etiqueta="Nueva contraseña">
            <input className="entrada" type="password" autoComplete="new-password" required value={nueva} onChange={(e) => setNueva(e.target.value)} />
          </Campo>
          <Campo etiqueta="Confirmar nueva contraseña">
            <input className="entrada" type="password" autoComplete="new-password" required value={confirmar} onChange={(e) => setConfirmar(e.target.value)} />
          </Campo>
          <ul className="grid grid-cols-2 gap-1.5 text-sm">
            {reglas.map((r) => <li key={r.texto} className={r.ok ? 'text-verde' : 'text-meta'}>{r.ok ? '✓' : '•'} {r.texto}</li>)}
          </ul>
          {error && <Aviso tipo="error">{error}</Aviso>}
          <button className="btn btn-primario w-full py-3" disabled={enviando}>
            {enviando ? <Loader2 className="size-5 animate-spin" /> : <KeyRound className="size-5" />}Guardar contraseña
          </button>
          <button type="button" className="btn btn-fantasma" onClick={() => void salir()}>Cerrar sesión</button>
        </div>
      </form>
    </div>
  );
}
