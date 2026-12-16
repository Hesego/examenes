-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "Rol" AS ENUM ('SUPER_ADMIN', 'ADMIN', 'USUARIO');

-- CreateEnum
CREATE TYPE "OrigenSolicitud" AS ENUM ('FORMULARIO', 'PLANTILLA');

-- CreateEnum
CREATE TYPE "EstadoCruce" AS ENUM ('PENDIENTE', 'CONCILIADO', 'CON_DIFERENCIAS', 'VERIFICADO', 'RECHAZADO', 'NO_REPORTADO');

-- CreateEnum
CREATE TYPE "EstadoCorreo" AS ENUM ('PENDIENTE', 'ENVIADO', 'FALLIDO', 'OMITIDO');

-- CreateEnum
CREATE TYPE "Aptitud" AS ENUM ('APTO', 'NO_APTO', 'APTO_CON_RESTRICCIONES');

-- CreateEnum
CREATE TYPE "EstadoAtencion" AS ENUM ('CONCILIADO', 'CON_DIFERENCIAS', 'NO_REGISTRADO', 'DUPLICADO', 'VERIFICADO', 'RECHAZADO');

-- CreateEnum
CREATE TYPE "TipoAlerta" AS ENUM ('NO_REGISTRADO', 'NO_REPORTADO', 'NOMBRE_DIFERENTE', 'TIPO_DIFERENTE', 'FECHA_DIFERENTE', 'CIUDAD_DIFERENTE', 'CARGO_DIFERENTE', 'CONTRATO_DIFERENTE', 'EXAMEN_NO_SOLICITADO', 'EXAMEN_NO_COBRADO', 'TARIFA_DIFERENTE', 'DOBLE_COBRO');

-- CreateEnum
CREATE TYPE "Severidad" AS ENUM ('ALTA', 'MEDIA', 'BAJA');

-- CreateEnum
CREATE TYPE "EstadoAlerta" AS ENUM ('ABIERTA', 'RESUELTA');

-- CreateEnum
CREATE TYPE "EstadoCarga" AS ENUM ('BORRADOR', 'CONFIRMADA', 'DESCARTADA');

-- CreateTable
CREATE TABLE "usuarios" (
    "id" UUID NOT NULL,
    "nombre" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "rol" "Rol" NOT NULL DEFAULT 'USUARIO',
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "debeCambiarPassword" BOOLEAN NOT NULL DEFAULT true,
    "intentosFallidos" INTEGER NOT NULL DEFAULT 0,
    "bloqueadoHasta" TIMESTAMP(3),
    "ultimoAcceso" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "usuarios_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sesiones" (
    "id" UUID NOT NULL,
    "usuarioId" UUID NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiraEn" TIMESTAMP(3) NOT NULL,
    "revocadaEn" TIMESTAMP(3),
    "ip" TEXT,
    "userAgent" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sesiones_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sedes_contrato" (
    "id" UUID NOT NULL,
    "codigo" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "sedes_contrato_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cargos" (
    "id" UUID NOT NULL,
    "nombre" TEXT NOT NULL,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "cargos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ciudades" (
    "id" UUID NOT NULL,
    "nombre" TEXT NOT NULL,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ciudades_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tipos_examen" (
    "id" UUID NOT NULL,
    "nombre" TEXT NOT NULL,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tipos_examen_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "examenes" (
    "id" UUID NOT NULL,
    "nombre" TEXT NOT NULL,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "examenes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sedes_ips" (
    "id" UUID NOT NULL,
    "nombre" TEXT NOT NULL,
    "direccion" TEXT NOT NULL,
    "telefono" TEXT,
    "ciudadId" UUID NOT NULL,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "sedes_ips_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tarifas" (
    "id" UUID NOT NULL,
    "examenId" UUID NOT NULL,
    "ciudadId" UUID NOT NULL,
    "valor" INTEGER NOT NULL,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tarifas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "solicitudes" (
    "id" UUID NOT NULL,
    "consecutivo" SERIAL NOT NULL,
    "cedula" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "correo" TEXT NOT NULL,
    "celular" TEXT NOT NULL,
    "sedeContratoId" UUID NOT NULL,
    "cargoId" UUID NOT NULL,
    "tipoExamenId" UUID NOT NULL,
    "ciudadId" UUID NOT NULL,
    "sedeIpsId" UUID NOT NULL,
    "fechaCita" DATE NOT NULL,
    "horaCita" TEXT NOT NULL,
    "indicaciones" TEXT,
    "origen" "OrigenSolicitud" NOT NULL DEFAULT 'FORMULARIO',
    "cargaId" UUID,
    "creadoPorId" UUID NOT NULL,
    "estadoCruce" "EstadoCruce" NOT NULL DEFAULT 'PENDIENTE',
    "cruzadaEn" TIMESTAMP(3),
    "aptitud" "Aptitud",
    "contratado" BOOLEAN,
    "fechaIngreso" DATE,
    "resultadoObs" TEXT,
    "resultadoPorId" UUID,
    "resultadoEn" TIMESTAMP(3),
    "correoEstado" "EstadoCorreo" NOT NULL DEFAULT 'PENDIENTE',
    "correoIntentos" INTEGER NOT NULL DEFAULT 0,
    "correoEnviadoEn" TIMESTAMP(3),
    "correoError" TEXT,
    "eliminado" BOOLEAN NOT NULL DEFAULT false,
    "eliminadoMotivo" TEXT,
    "eliminadoPorId" UUID,
    "eliminadoEn" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "solicitudes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "solicitud_examenes" (
    "solicitudId" UUID NOT NULL,
    "examenId" UUID NOT NULL,
    "activo" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "solicitud_examenes_pkey" PRIMARY KEY ("solicitudId","examenId")
);

-- CreateTable
CREATE TABLE "cargas_plantilla" (
    "id" UUID NOT NULL,
    "archivoNombre" TEXT NOT NULL,
    "usuarioId" UUID NOT NULL,
    "estado" "EstadoCarga" NOT NULL DEFAULT 'BORRADOR',
    "filasTotal" INTEGER NOT NULL,
    "filasValidas" INTEGER NOT NULL,
    "filasConError" INTEGER NOT NULL,
    "filas" JSONB NOT NULL,
    "confirmadaEn" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cargas_plantilla_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "informes_ips" (
    "id" UUID NOT NULL,
    "archivoNombre" TEXT NOT NULL,
    "importadoPorId" UUID NOT NULL,
    "fechaDesde" DATE,
    "fechaHasta" DATE,
    "totalFilas" INTEGER NOT NULL,
    "totalValor" INTEGER NOT NULL,
    "resumen" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "informes_ips_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "atenciones_ips" (
    "id" UUID NOT NULL,
    "informeId" UUID NOT NULL,
    "filaExcel" INTEGER NOT NULL,
    "documento" TEXT NOT NULL,
    "comprobante" TEXT NOT NULL,
    "fecha" DATE,
    "empresa" TEXT NOT NULL,
    "centroCosto" TEXT,
    "ciudad" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "ocupacion" TEXT,
    "tipoExamen" TEXT NOT NULL,
    "examenes" JSONB NOT NULL,
    "total" INTEGER NOT NULL,
    "estado" "EstadoAtencion" NOT NULL,
    "solicitudId" UUID,
    "duplicadaDeId" UUID,
    "verificadaPorId" UUID,
    "verificadaEn" TIMESTAMP(3),
    "verificacionObs" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "atenciones_ips_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "alertas" (
    "id" UUID NOT NULL,
    "tipo" "TipoAlerta" NOT NULL,
    "severidad" "Severidad" NOT NULL,
    "mensaje" TEXT NOT NULL,
    "detalle" JSONB,
    "solicitudId" UUID,
    "atencionId" UUID,
    "estado" "EstadoAlerta" NOT NULL DEFAULT 'ABIERTA',
    "resueltaPorId" UUID,
    "resueltaEn" TIMESTAMP(3),
    "comentario" TEXT,
    "notificadaEn" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "alertas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "auditoria" (
    "id" BIGSERIAL NOT NULL,
    "usuarioId" UUID,
    "accion" TEXT NOT NULL,
    "entidad" TEXT NOT NULL,
    "entidadId" TEXT,
    "detalle" JSONB,
    "ip" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "auditoria_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "usuarios_email_key" ON "usuarios"("email");

-- CreateIndex
CREATE UNIQUE INDEX "sesiones_tokenHash_key" ON "sesiones"("tokenHash");

-- CreateIndex
CREATE INDEX "sesiones_usuarioId_idx" ON "sesiones"("usuarioId");

-- CreateIndex
CREATE UNIQUE INDEX "sedes_contrato_codigo_key" ON "sedes_contrato"("codigo");

-- CreateIndex
CREATE UNIQUE INDEX "cargos_nombre_key" ON "cargos"("nombre");

-- CreateIndex
CREATE UNIQUE INDEX "ciudades_nombre_key" ON "ciudades"("nombre");

-- CreateIndex
CREATE UNIQUE INDEX "tipos_examen_nombre_key" ON "tipos_examen"("nombre");

-- CreateIndex
CREATE UNIQUE INDEX "examenes_nombre_key" ON "examenes"("nombre");

-- CreateIndex
CREATE UNIQUE INDEX "sedes_ips_nombre_ciudadId_key" ON "sedes_ips"("nombre", "ciudadId");

-- CreateIndex
CREATE UNIQUE INDEX "tarifas_examenId_ciudadId_key" ON "tarifas"("examenId", "ciudadId");

-- CreateIndex
CREATE UNIQUE INDEX "solicitudes_consecutivo_key" ON "solicitudes"("consecutivo");

-- CreateIndex
CREATE INDEX "solicitudes_cedula_idx" ON "solicitudes"("cedula");

-- CreateIndex
CREATE INDEX "solicitudes_creadoPorId_idx" ON "solicitudes"("creadoPorId");

-- CreateIndex
CREATE INDEX "solicitudes_estadoCruce_idx" ON "solicitudes"("estadoCruce");

-- CreateIndex
CREATE INDEX "atenciones_ips_documento_idx" ON "atenciones_ips"("documento");

-- CreateIndex
CREATE INDEX "atenciones_ips_comprobante_idx" ON "atenciones_ips"("comprobante");

-- CreateIndex
CREATE INDEX "alertas_estado_idx" ON "alertas"("estado");

-- CreateIndex
CREATE INDEX "alertas_solicitudId_idx" ON "alertas"("solicitudId");

-- CreateIndex
CREATE INDEX "alertas_atencionId_idx" ON "alertas"("atencionId");

-- CreateIndex
CREATE INDEX "auditoria_entidad_entidadId_idx" ON "auditoria"("entidad", "entidadId");

-- CreateIndex
CREATE INDEX "auditoria_createdAt_idx" ON "auditoria"("createdAt");

-- AddForeignKey
ALTER TABLE "sesiones" ADD CONSTRAINT "sesiones_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sedes_ips" ADD CONSTRAINT "sedes_ips_ciudadId_fkey" FOREIGN KEY ("ciudadId") REFERENCES "ciudades"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tarifas" ADD CONSTRAINT "tarifas_examenId_fkey" FOREIGN KEY ("examenId") REFERENCES "examenes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tarifas" ADD CONSTRAINT "tarifas_ciudadId_fkey" FOREIGN KEY ("ciudadId") REFERENCES "ciudades"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "solicitudes" ADD CONSTRAINT "solicitudes_sedeContratoId_fkey" FOREIGN KEY ("sedeContratoId") REFERENCES "sedes_contrato"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "solicitudes" ADD CONSTRAINT "solicitudes_cargoId_fkey" FOREIGN KEY ("cargoId") REFERENCES "cargos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "solicitudes" ADD CONSTRAINT "solicitudes_tipoExamenId_fkey" FOREIGN KEY ("tipoExamenId") REFERENCES "tipos_examen"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "solicitudes" ADD CONSTRAINT "solicitudes_ciudadId_fkey" FOREIGN KEY ("ciudadId") REFERENCES "ciudades"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "solicitudes" ADD CONSTRAINT "solicitudes_sedeIpsId_fkey" FOREIGN KEY ("sedeIpsId") REFERENCES "sedes_ips"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "solicitudes" ADD CONSTRAINT "solicitudes_cargaId_fkey" FOREIGN KEY ("cargaId") REFERENCES "cargas_plantilla"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "solicitudes" ADD CONSTRAINT "solicitudes_creadoPorId_fkey" FOREIGN KEY ("creadoPorId") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "solicitud_examenes" ADD CONSTRAINT "solicitud_examenes_solicitudId_fkey" FOREIGN KEY ("solicitudId") REFERENCES "solicitudes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "solicitud_examenes" ADD CONSTRAINT "solicitud_examenes_examenId_fkey" FOREIGN KEY ("examenId") REFERENCES "examenes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cargas_plantilla" ADD CONSTRAINT "cargas_plantilla_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "informes_ips" ADD CONSTRAINT "informes_ips_importadoPorId_fkey" FOREIGN KEY ("importadoPorId") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "atenciones_ips" ADD CONSTRAINT "atenciones_ips_informeId_fkey" FOREIGN KEY ("informeId") REFERENCES "informes_ips"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "atenciones_ips" ADD CONSTRAINT "atenciones_ips_solicitudId_fkey" FOREIGN KEY ("solicitudId") REFERENCES "solicitudes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alertas" ADD CONSTRAINT "alertas_solicitudId_fkey" FOREIGN KEY ("solicitudId") REFERENCES "solicitudes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alertas" ADD CONSTRAINT "alertas_atencionId_fkey" FOREIGN KEY ("atencionId") REFERENCES "atenciones_ips"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "auditoria" ADD CONSTRAINT "auditoria_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;

