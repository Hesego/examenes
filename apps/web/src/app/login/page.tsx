'use client';
import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Loader2, LogIn } from 'lucide-react';
import { api } from '@/lib/api';
import { useSesion } from '@/lib/sesion';
import type { Usuario } from '@/lib/tipos';
import { Aviso, Campo } from '@/components/ui';

function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const router = useRouter();
  const params = useSearchParams();
  const { recargar } = useSesion();

  async function entrar(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setEnviando(true);
    try {
      const u = await api<Usuario>('/auth/login', { method: 'POST', json: { email, password } });
      await recargar();
      const volver = params.get('volver');
      router.replace(u.debeCambiarPassword ? '/cambiar-password' : volver && volver.startsWith('/') && !volver.startsWith('//') ? volver : '/');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-[1.05fr_1fr]">
      {/* Panel navy con corte diagonal (sistema visual) */}
      <div className="relative hidden overflow-hidden bg-gradient-to-br from-navy to-navy-2 lg:block" style={{ clipPath: 'polygon(0 0, 100% 0, 88% 100%, 0 100%)' }}>
        <div className="absolute inset-y-0 right-[10%] w-3 origin-top skew-x-[-7deg] bg-gradient-to-b from-teal-vivo to-naranja opacity-90" />
        <div className="flex h-full flex-col justify-between p-14 text-texto-navy">
          <div className="font-[family-name:var(--font-etiqueta)] text-sm font-bold uppercase tracking-[0.25em] text-kicker-navy">Hesego Ingeniería S.A.S. · Gestión Humana</div>
          <div>
            <h1 className="titular text-[4.2rem] text-white">Exámenes<br />médicos<br /><span className="text-[#FFB980]">ocupacionales</span></h1>
            <div className="mt-5 h-2 w-48 rounded-full bg-gradient-to-r from-naranja to-teal-vivo" />
            <p className="mt-6 max-w-md text-lg text-texto-navy/90">Registra a cada persona que envías a exámenes y cruza automáticamente el informe de la IPS por número de cédula.</p>
          </div>
          <div className="titular text-xl text-white/90">«Trabajamos de manera segura, confiable y diligente.»</div>
        </div>
      </div>

      <div className="flex items-center justify-center p-6">
        <form onSubmit={entrar} className="tarjeta tarjeta-acento w-full max-w-md p-8">
          <div className="kicker">Acceso a la plataforma</div>
          <h2 className="titular mt-1 text-4xl">Iniciar sesión</h2>
          <div className="regla mt-3" />
          <div className="mt-7 flex flex-col gap-4">
            <Campo etiqueta="Correo corporativo">
              <input className="entrada" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} autoFocus />
            </Campo>
            <Campo etiqueta="Contraseña">
              <input className="entrada" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
            </Campo>
            {error && <Aviso tipo="error">{error}</Aviso>}
            <button className="btn btn-primario mt-2 w-full py-3" disabled={enviando}>
              {enviando ? <Loader2 className="size-5 animate-spin" /> : <LogIn className="size-5" />}Ingresar
            </button>
            <p className="text-center text-sm text-meta">¿Olvidaste tu contraseña? Pídele al super administrador que la restablezca.</p>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function Pagina() {
  return <Suspense><Login /></Suspense>;
}
