# Exámenes médicos ocupacionales · Hesego Ingeniería S.A.S.

Plataforma web que reemplaza la plantilla de Excel «Relación de exámenes médicos» y cruza automáticamente,
por número de cédula, lo que registra Hesego con el informe de atenciones que envía la IPS.

## Qué hace

| Rol | Puede |
|---|---|
| **Usuario** | Registrar envíos a exámenes (formulario o carga masiva con la plantilla) y ver solo sus registros. Edita, no elimina. Recibe las alertas de sus registros. |
| **Administrador** | Todo lo anterior sobre todos los registros, importar el informe de la IPS, verificar identidades, resolver alertas, registrar resultado (apto / contratado / fecha de ingreso), administrar catálogos y eliminar registros (eliminación lógica con motivo). |
| **Super admin** | Todo lo anterior, más usuarios y roles, auditoría y exportación de datos. |

- **Correo al trabajador** con fecha, hora, lugar, exámenes e indicaciones al registrar (formulario o plantilla) y al cambiar la cita.
- **Plantilla de Excel** generada con listas desplegables vivas (catálogos vigentes). Si se sube vacía, se informa y se omite; si tiene filas, se muestra una vista previa con errores por fila antes de cargar.
- **Cruce automático** al importar el informe de la IPS (hoja «Consolidado», encabezados en la fila 5; se leen también las filas ocultas por filtros). Alertas: no registrado por Hesego, no reportado por la IPS, identidad (nombre) distinta, tipo de examen, fecha fuera de rango, centro de costo, ciudad, cargo, exámenes cobrados no solicitados o no cobrados, tarifa distinta y doble cobro.
- **Verificación lado a lado** para que el administrador confirme que quien se registró es quien se hizo los exámenes, y vinculación manual cuando la cédula se digitó mal.
- **Auditoría** de solo inserción: la base de datos no permite a la API borrar filas ni modificar la auditoría.

## Estructura

```
apps/api     API NestJS + Prisma (PostgreSQL), init de base y pruebas
apps/web     Interfaz Next.js (App Router) con el sistema visual del Manual de Marca
docker/      Dockerfiles (api, init y web)
stack/       Stack de Portainer (Docker Swarm + Traefik)
docs/        Guía de despliegue
```

## Desarrollo

Requiere Node 22 y un PostgreSQL accesible.

```bash
npm ci
cp .env.example apps/api/.env      # ajuste las URLs de base de datos
npm run init:db -w apps/api        # con las variables de rrhh-init (ver docs/despliegue.md)
npm run dev:api                    # API en http://localhost:4000
npm run dev:web                    # Web en http://localhost:3000 (redirige /api a la API)
npm test                           # pruebas de la lógica de cruce y de la plantilla
```

Las imágenes se construyen y publican en DockerHub con GitHub Actions; ver [docs/despliegue.md](docs/despliegue.md).
