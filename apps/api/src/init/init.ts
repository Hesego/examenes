/**
 * rrhh-init: prepara la base en cada despliegue y termina. Todo es idempotente.
 *  1. (Opcional, con el superusuario) crea los roles rrhh_owner y rrhh_app y la base rrhh_hesego.
 *  2. Aplica las migraciones de Prisma con rrhh_owner.
 *  3. Otorga a rrhh_app solo SELECT, INSERT y UPDATE (nunca DELETE) y, sobre la auditoría, solo SELECT e INSERT.
 *  4. Crea el super administrador inicial si no existe.
 */
import { spawnSync } from 'child_process';
import * as path from 'path';
import { Client } from 'pg';
import * as bcrypt from 'bcryptjs';

const env = (n: string, def?: string) => {
  const v = process.env[n];
  if (v === undefined || v === '') {
    if (def !== undefined) return def;
    throw new Error(`Falta la variable ${n}`);
  }
  return v;
};

const host = env('PGHOST', 'localhost');
const port = Number(env('PGPORT', '5432'));
const db = env('RRHH_DB_NAME', 'rrhh_hesego');
const owner = env('RRHH_OWNER_USER', 'rrhh_owner');
const ownerPass = env('RRHH_OWNER_PASSWORD');
const app = env('RRHH_APP_USER', 'rrhh_app');
const appPass = env('RRHH_APP_PASSWORD');
const superUser = env('POSTGRES_SUPERUSER', 'postgres');
const superPass = process.env.POSTGRES_SUPERUSER_PASSWORD ?? '';

const log = (m: string) => console.log(`[rrhh-init] ${m}`);

async function conSuperusuario() {
  if (!superPass) {
    log('Sin POSTGRES_SUPERUSER_PASSWORD: se asume que la base y los roles ya existen.');
    return;
  }
  const c = new Client({ host, port, user: superUser, password: superPass, database: 'postgres' });
  await c.connect();
  try {
    for (const [rol, pass] of [[owner, ownerPass], [app, appPass]] as const) {
      const existe = await c.query('SELECT 1 FROM pg_roles WHERE rolname = $1', [rol]);
      const sql = existe.rowCount
        ? `ALTER ROLE ${c.escapeIdentifier(rol)} WITH LOGIN PASSWORD ${c.escapeLiteral(pass)}`
        : `CREATE ROLE ${c.escapeIdentifier(rol)} WITH LOGIN PASSWORD ${c.escapeLiteral(pass)}`;
      await c.query(sql);
      log(`Rol ${rol} ${existe.rowCount ? 'actualizado' : 'creado'}`);
    }
    const base = await c.query('SELECT 1 FROM pg_database WHERE datname = $1', [db]);
    if (!base.rowCount) {
      await c.query(`CREATE DATABASE ${c.escapeIdentifier(db)} OWNER ${c.escapeIdentifier(owner)} ENCODING 'UTF8'`);
      log(`Base ${db} creada`);
    }
    await c.query(`REVOKE ALL ON DATABASE ${c.escapeIdentifier(db)} FROM PUBLIC`);
    await c.query(`GRANT CONNECT ON DATABASE ${c.escapeIdentifier(db)} TO ${c.escapeIdentifier(app)}`);
    await c.query(`GRANT ALL ON DATABASE ${c.escapeIdentifier(db)} TO ${c.escapeIdentifier(owner)}`);
  } finally {
    await c.end();
  }
}

function migrar() {
  const url = `postgresql://${encodeURIComponent(owner)}:${encodeURIComponent(ownerPass)}@${host}:${port}/${db}?schema=public`;
  const raiz = path.resolve(__dirname, '..', '..');
  // Se resuelve el CLI de Prisma aunque npm lo haya instalado en el node_modules de la raíz del monorepo
  const cli = require.resolve('prisma/build/index.js', { paths: [raiz] });
  log('Aplicando migraciones…');
  const r = spawnSync(process.execPath, [cli, 'migrate', 'deploy', '--schema', path.join(raiz, 'prisma', 'schema.prisma')], {
    env: { ...process.env, DATABASE_URL: url }, stdio: 'inherit', cwd: raiz,
  });
  if (r.status !== 0) throw new Error('Las migraciones fallaron');
}

async function permisosYSemilla() {
  const c = new Client({ host, port, user: owner, password: ownerPass, database: db });
  await c.connect();
  const A = c.escapeIdentifier(app);
  try {
    // En PostgreSQL < 15 el esquema public pertenece a postgres y este REVOKE no aplica: no es fatal.
    await c.query(`REVOKE CREATE ON SCHEMA public FROM PUBLIC`).catch(() => log('Aviso: no se pudo revocar CREATE en public (PostgreSQL < 15)'));
    await c.query('BEGIN');
    await c.query(`GRANT USAGE ON SCHEMA public TO ${A}`);
    await c.query(`REVOKE ALL ON ALL TABLES IN SCHEMA public FROM ${A}`);
    await c.query(`GRANT SELECT, INSERT, UPDATE ON ALL TABLES IN SCHEMA public TO ${A}`);
    await c.query(`REVOKE UPDATE ON TABLE auditoria FROM ${A}`);
    // Única excepción al "nunca DELETE": el super administrador puede borrar informes de la IPS y alertas (p. ej. de pruebas)
    await c.query(`GRANT DELETE ON TABLE informes_ips, atenciones_ips, alertas TO ${A}`);
    await c.query(`REVOKE ALL ON TABLE _prisma_migrations FROM ${A}`);
    await c.query(`GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO ${A}`);
    await c.query(`ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE ON TABLES TO ${A}`);
    await c.query(`ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO ${A}`);
    await c.query('COMMIT');
    log(`Permisos de ${app}: SELECT/INSERT/UPDATE; DELETE solo en informes_ips, atenciones_ips y alertas; auditoría solo SELECT/INSERT`);

    const email = (process.env.ADMIN_EMAIL ?? '').trim().toLowerCase();
    const pass = process.env.ADMIN_PASSWORD ?? '';
    if (email && pass) {
      const existe = await c.query('SELECT 1 FROM usuarios WHERE email = $1', [email]);
      if (!existe.rowCount) {
        const hash = await bcrypt.hash(pass, 12);
        await c.query(
          `INSERT INTO usuarios (id, nombre, email, "passwordHash", rol, activo, "debeCambiarPassword", "intentosFallidos", "createdAt", "updatedAt")
           VALUES (gen_random_uuid(), $1, $2, $3, 'SUPER_ADMIN', true, true, 0, now(), now())`,
          [process.env.ADMIN_NOMBRE || 'Super administrador', email, hash],
        );
        await c.query(`INSERT INTO auditoria (accion, entidad, detalle, "createdAt") VALUES ('SEMILLA_SUPER_ADMIN', 'usuario', $1, now())`, [JSON.stringify({ email })]);
        log(`Super administrador ${email} creado (debe cambiar la contraseña al ingresar)`);
      } else {
        log(`Super administrador ${email} ya existe`);
      }
    } else {
      log('Sin ADMIN_EMAIL/ADMIN_PASSWORD: no se crea el super administrador inicial');
    }
  } catch (e) {
    await c.query('ROLLBACK').catch(() => undefined);
    throw e;
  } finally {
    await c.end();
  }
}

async function esperarBase() {
  for (let i = 1; i <= 30; i++) {
    const c = new Client({ host, port, user: superPass ? superUser : owner, password: superPass || ownerPass, database: superPass ? 'postgres' : db });
    try {
      await c.connect();
      await c.end();
      return;
    } catch (e) {
      log(`Esperando PostgreSQL en ${host}:${port} (${i}/30): ${(e as Error).message}`);
      await new Promise((r) => setTimeout(r, 3000));
    }
  }
  throw new Error('PostgreSQL no respondió');
}

(async () => {
  await esperarBase();
  await conSuperusuario();
  migrar();
  await permisosYSemilla();
  log('Listo');
})().catch((e) => {
  console.error(`[rrhh-init] ERROR: ${(e as Error).message}`);
  process.exit(1);
});
