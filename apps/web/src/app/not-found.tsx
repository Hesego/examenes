import Link from 'next/link';

export default function NoEncontrado() {
  return (
    <div className="py-20 text-center">
      <div className="kicker">Error 404</div>
      <h1 className="titular mt-2 text-5xl">Página no encontrada</h1>
      <div className="regla mx-auto mt-4" />
      <Link href="/" className="btn btn-primario mt-8">Volver al inicio</Link>
    </div>
  );
}
