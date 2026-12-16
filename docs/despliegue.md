# Despliegue

## 1. GitHub Actions → DockerHub

El workflow `.github/workflows/docker-publish.yml` corre las pruebas en cada push y pull request y, en `main` (o con una etiqueta `v*`),
publica tres imágenes:

| Imagen | Contenido |
|---|---|
| `examenes-api` | API NestJS |
| `examenes-init` | Migraciones, permisos de base y super admin inicial |
| `examenes-web` | Interfaz Next.js |

En el repositorio de GitHub (Settings → Secrets and variables → Actions) defina:

- Secreto `DOCKERHUB_USERNAME`
- Secreto `DOCKERHUB_TOKEN` (token de acceso de DockerHub con permiso de escritura)
- Variable `DOCKERHUB_NAMESPACE` (opcional; por defecto, el usuario de DockerHub)

Etiquetas publicadas: `latest` (rama main), `sha-xxxxxxx` y la versión semántica si se publica una etiqueta `v1.2.3`.

## 2. Portainer

Portainer → Stacks → Add stack → pegue `stack/portainer-stack.yml` y defina estas variables:

| Variable | Obligatoria | Descripción |
|---|:-:|---|
| `DOCKERHUB_NAMESPACE` | ✔ | Usuario u organización de DockerHub |
| `RRHH_IMAGE_TAG` | | Etiqueta a desplegar (por defecto `latest`) |
| `RRHH_HOST` | | Por defecto `examenes.devops.hesegoingenieria.com` |
| `RRHH_DB_HOST` | | Por defecto `postgres` (servicio del stack `postgres`; nunca el `tf-db` de Terraformars) |
| `RRHH_OWNER_PASSWORD` | ✔ | Contraseña del rol `rrhh_owner` (migraciones y respaldos) |
| `RRHH_APP_PASSWORD` | ✔ | Contraseña del rol `rrhh_app` (API) |
| `POSTGRES_SUPERUSER_PASSWORD` | 1.ª vez | Solo para crear la base y los roles; puede quitarse después |
| `RRHH_JWT_ACCESS_SECRET` | ✔ | Secreto aleatorio largo (p. ej. `openssl rand -base64 48`) |
| `RRHH_JWT_REFRESH_SECRET` | ✔ | Otro secreto aleatorio distinto |
| `RRHH_ADMIN_EMAIL` | ✔ | Correo del super admin inicial |
| `RRHH_ADMIN_PASSWORD` | ✔ | Contraseña inicial (se obliga a cambiarla al ingresar) |
| `RRHH_ADMIN_NOMBRE` | | Nombre del super admin inicial |
| `SMTP_USER` | ✔ | Cuenta de Gmail que envía los correos |
| `SMTP_PASSWORD` | ✔ | **Contraseña de aplicación** de Google (requiere verificación en dos pasos) |
| `RRHH_MAIL_FROM` | | Remitente; por defecto `SMTP_USER` |
| `RRHH_MAIL_ENABLED` | | `true` por defecto; `false` para no enviar correos |
| `RRHH_CRUCE_VENTANA_DIAS` | | Días de tolerancia entre cita y atención (30) |
| `RRHH_NO_REPORTADO_DIAS` | | Días tras la cita para alertar «no reportado» (15) |
| `RRHH_ALERTAS_CRON` | | Revisión diaria (por defecto `0 6 * * *`, hora de Colombia) |
| `RRHH_BACKUP_REPLICAS` | | `1` para activar el respaldo diario con `pg_dump` |

Orden en el primer despliegue: `rrhh-init` crea roles, base y tablas y queda en estado *Complete*;
`rrhh-api` reintenta hasta que la base esté lista. Después, ingrese con `RRHH_ADMIN_EMAIL`, cambie la contraseña y:

1. Cree los catálogos (sedes-contrato con su centro de costo, cargos, ciudades, tipos de examen, exámenes, sedes de la IPS y, si quiere validar valores, tarifas).
   Los exámenes también se crean solos al importar el primer informe de la IPS.
2. Cree los usuarios (reciben la contraseña temporal por correo).

Límite de Gmail: unos 500 correos al día con una cuenta personal (2.000 con Google Workspace).

## 3. Seguridad de datos

- `rrhh_app` tiene `SELECT`, `INSERT` y `UPDATE`. Solo puede borrar (`DELETE`) en `informes_ips`, `atenciones_ips` y `alertas`, para que el super administrador elimine informes y alertas de prueba; el resto se elimina de forma lógica. Sobre `auditoria` solo `SELECT` e `INSERT`.
- Eliminar un registro es lógico (queda marcado, con motivo, usuario y fecha) y puede restaurarse.
- Sesión con cookies `httpOnly` + `SameSite=Strict`, cabecera anti-CSRF, contraseñas con bcrypt, bloqueo de 15 minutos tras 5 intentos fallidos.
- Los archivos con datos reales (informes de la IPS, plantillas diligenciadas) no se versionan (`.gitignore`).
