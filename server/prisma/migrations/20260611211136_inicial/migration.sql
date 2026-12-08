-- CreateEnum
CREATE TYPE "Rol" AS ENUM ('ADMIN', 'EDITOR', 'LECTOR');

-- CreateEnum
CREATE TYPE "Moneda" AS ENUM ('GTQ', 'USD');

-- CreateEnum
CREATE TYPE "TipoIngreso" AS ENUM ('RECURRENTE', 'PROYECTO');

-- CreateEnum
CREATE TYPE "EtapaOportunidad" AS ENUM ('CONTACTO_ESTABLECIDO', 'REUNION_AGENDADA', 'HACIENDO_COTIZACION', 'COTIZACION_ENVIADA', 'NEGOCIO_COMENZADO', 'CIERRE_GANADO', 'CIERRE_PERDIDO');

-- CreateEnum
CREATE TYPE "EstadoCotizacion" AS ENUM ('BORRADOR', 'ENVIADA', 'ACEPTADA', 'RECHAZADA');

-- CreateEnum
CREATE TYPE "EstadoCuota" AS ENUM ('PENDIENTE', 'PAGADA');

-- CreateEnum
CREATE TYPE "TipoCosto" AS ENUM ('DIRECTO', 'FIJO');

-- CreateEnum
CREATE TYPE "Periodicidad" AS ENUM ('UNICA', 'MENSUAL', 'ANUAL');

-- CreateEnum
CREATE TYPE "EtapaProduccion" AS ENUM ('GRABACION', 'EDICION_AUDIO', 'DISENO_PORTADA', 'EDICION_VIDEO', 'PUBLICACION');

-- CreateEnum
CREATE TYPE "EstadoProyecto" AS ENUM ('ACTIVO', 'PAUSADO', 'TERMINADO');

-- CreateEnum
CREATE TYPE "TipoTarifa" AS ENUM ('HORA', 'EPISODIO', 'PROYECTO');

-- CreateTable
CREATE TABLE "Usuario" (
    "id" SERIAL NOT NULL,
    "nombre" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "rol" "Rol" NOT NULL DEFAULT 'EDITOR',
    "temaOscuro" BOOLEAN NOT NULL DEFAULT true,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Usuario_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Empresa" (
    "id" SERIAL NOT NULL,
    "nombre" TEXT NOT NULL,
    "monedaBase" "Moneda" NOT NULL DEFAULT 'GTQ',
    "nit" TEXT,
    "regimenFiscal" TEXT,
    "direccion" TEXT,
    "notas" TEXT,
    "activa" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "Empresa_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Cliente" (
    "id" SERIAL NOT NULL,
    "empresaId" INTEGER NOT NULL,
    "nombre" TEXT NOT NULL,
    "contacto" TEXT,
    "email" TEXT,
    "telefono" TEXT,
    "nit" TEXT,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "notas" TEXT,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Cliente_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Colaborador" (
    "id" SERIAL NOT NULL,
    "nombre" TEXT NOT NULL,
    "rol" TEXT,
    "tarifa" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "tipoTarifa" "TipoTarifa" NOT NULL DEFAULT 'EPISODIO',
    "moneda" "Moneda" NOT NULL DEFAULT 'GTQ',
    "email" TEXT,
    "activo" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "Colaborador_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Oportunidad" (
    "id" SERIAL NOT NULL,
    "empresaId" INTEGER NOT NULL,
    "clienteId" INTEGER NOT NULL,
    "responsableId" INTEGER,
    "nombre" TEXT NOT NULL,
    "etapa" "EtapaOportunidad" NOT NULL DEFAULT 'CONTACTO_ESTABLECIDO',
    "posicion" INTEGER NOT NULL DEFAULT 0,
    "tipo" "TipoIngreso" NOT NULL DEFAULT 'PROYECTO',
    "valorEstimado" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "moneda" "Moneda" NOT NULL DEFAULT 'GTQ',
    "probabilidad" INTEGER NOT NULL DEFAULT 50,
    "fechaCreacion" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "fechaCierreEstimada" TIMESTAMP(3),
    "fechaCierre" TIMESTAMP(3),
    "fechaRecordatorio" TIMESTAMP(3),
    "motivoPerdida" TEXT,
    "enReactivacion" BOOLEAN NOT NULL DEFAULT false,
    "notas" TEXT,

    CONSTRAINT "Oportunidad_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Cotizacion" (
    "id" SERIAL NOT NULL,
    "numero" TEXT NOT NULL,
    "empresaId" INTEGER NOT NULL,
    "clienteId" INTEGER NOT NULL,
    "oportunidadId" INTEGER,
    "estado" "EstadoCotizacion" NOT NULL DEFAULT 'BORRADOR',
    "tipo" "TipoIngreso" NOT NULL DEFAULT 'PROYECTO',
    "moneda" "Moneda" NOT NULL DEFAULT 'GTQ',
    "plantilla" TEXT NOT NULL DEFAULT 'delio',
    "fecha" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "validezDias" INTEGER NOT NULL DEFAULT 30,
    "notas" TEXT,

    CONSTRAINT "Cotizacion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LineaCotizacion" (
    "id" SERIAL NOT NULL,
    "cotizacionId" INTEGER NOT NULL,
    "descripcion" TEXT NOT NULL,
    "cantidad" DECIMAL(10,2) NOT NULL DEFAULT 1,
    "precioUnitario" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "orden" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "LineaCotizacion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Proyecto" (
    "id" SERIAL NOT NULL,
    "empresaId" INTEGER NOT NULL,
    "clienteId" INTEGER NOT NULL,
    "cotizacionId" INTEGER,
    "oportunidadId" INTEGER,
    "nombre" TEXT NOT NULL,
    "tipo" "TipoIngreso" NOT NULL DEFAULT 'PROYECTO',
    "valorTotal" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "moneda" "Moneda" NOT NULL DEFAULT 'GTQ',
    "fechaInicio" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "fechaFin" TIMESTAMP(3),
    "margenObjetivo" DECIMAL(5,2),
    "numEpisodios" INTEGER,
    "estado" "EstadoProyecto" NOT NULL DEFAULT 'ACTIVO',
    "notas" TEXT,

    CONSTRAINT "Proyecto_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CuotaPago" (
    "id" SERIAL NOT NULL,
    "proyectoId" INTEGER NOT NULL,
    "numero" INTEGER NOT NULL DEFAULT 1,
    "descripcion" TEXT,
    "monto" DECIMAL(14,2) NOT NULL,
    "moneda" "Moneda" NOT NULL DEFAULT 'GTQ',
    "fechaVencimiento" TIMESTAMP(3) NOT NULL,
    "estado" "EstadoCuota" NOT NULL DEFAULT 'PENDIENTE',
    "fechaPago" TIMESTAMP(3),
    "numeroFactura" TEXT,
    "periodo" TEXT,

    CONSTRAINT "CuotaPago_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Costo" (
    "id" SERIAL NOT NULL,
    "empresaId" INTEGER NOT NULL,
    "proyectoId" INTEGER,
    "colaboradorId" INTEGER,
    "descripcion" TEXT NOT NULL,
    "monto" DECIMAL(14,2) NOT NULL,
    "moneda" "Moneda" NOT NULL DEFAULT 'GTQ',
    "tipo" "TipoCosto" NOT NULL DEFAULT 'DIRECTO',
    "periodicidad" "Periodicidad" NOT NULL DEFAULT 'UNICA',
    "fecha" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Costo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UnidadProduccion" (
    "id" SERIAL NOT NULL,
    "proyectoId" INTEGER NOT NULL,
    "nombre" TEXT NOT NULL,
    "etapa" "EtapaProduccion" NOT NULL DEFAULT 'GRABACION',
    "posicion" INTEGER NOT NULL DEFAULT 0,
    "completada" BOOLEAN NOT NULL DEFAULT false,
    "fechaEntrega" TIMESTAMP(3),
    "notas" TEXT,

    CONSTRAINT "UnidadProduccion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AsignacionColaborador" (
    "id" SERIAL NOT NULL,
    "unidadId" INTEGER NOT NULL,
    "colaboradorId" INTEGER NOT NULL,
    "costoId" INTEGER,

    CONSTRAINT "AsignacionColaborador_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Configuracion" (
    "clave" TEXT NOT NULL,
    "valor" TEXT NOT NULL,

    CONSTRAINT "Configuracion_pkey" PRIMARY KEY ("clave")
);

-- CreateIndex
CREATE UNIQUE INDEX "Usuario_email_key" ON "Usuario"("email");

-- CreateIndex
CREATE UNIQUE INDEX "Empresa_nombre_key" ON "Empresa"("nombre");

-- CreateIndex
CREATE UNIQUE INDEX "Cotizacion_numero_key" ON "Cotizacion"("numero");

-- CreateIndex
CREATE UNIQUE INDEX "CuotaPago_proyectoId_periodo_key" ON "CuotaPago"("proyectoId", "periodo");

-- CreateIndex
CREATE UNIQUE INDEX "AsignacionColaborador_unidadId_colaboradorId_key" ON "AsignacionColaborador"("unidadId", "colaboradorId");

-- AddForeignKey
ALTER TABLE "Cliente" ADD CONSTRAINT "Cliente_empresaId_fkey" FOREIGN KEY ("empresaId") REFERENCES "Empresa"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Oportunidad" ADD CONSTRAINT "Oportunidad_empresaId_fkey" FOREIGN KEY ("empresaId") REFERENCES "Empresa"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Oportunidad" ADD CONSTRAINT "Oportunidad_clienteId_fkey" FOREIGN KEY ("clienteId") REFERENCES "Cliente"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Oportunidad" ADD CONSTRAINT "Oportunidad_responsableId_fkey" FOREIGN KEY ("responsableId") REFERENCES "Usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Cotizacion" ADD CONSTRAINT "Cotizacion_empresaId_fkey" FOREIGN KEY ("empresaId") REFERENCES "Empresa"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Cotizacion" ADD CONSTRAINT "Cotizacion_clienteId_fkey" FOREIGN KEY ("clienteId") REFERENCES "Cliente"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Cotizacion" ADD CONSTRAINT "Cotizacion_oportunidadId_fkey" FOREIGN KEY ("oportunidadId") REFERENCES "Oportunidad"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LineaCotizacion" ADD CONSTRAINT "LineaCotizacion_cotizacionId_fkey" FOREIGN KEY ("cotizacionId") REFERENCES "Cotizacion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Proyecto" ADD CONSTRAINT "Proyecto_empresaId_fkey" FOREIGN KEY ("empresaId") REFERENCES "Empresa"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Proyecto" ADD CONSTRAINT "Proyecto_clienteId_fkey" FOREIGN KEY ("clienteId") REFERENCES "Cliente"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Proyecto" ADD CONSTRAINT "Proyecto_cotizacionId_fkey" FOREIGN KEY ("cotizacionId") REFERENCES "Cotizacion"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Proyecto" ADD CONSTRAINT "Proyecto_oportunidadId_fkey" FOREIGN KEY ("oportunidadId") REFERENCES "Oportunidad"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CuotaPago" ADD CONSTRAINT "CuotaPago_proyectoId_fkey" FOREIGN KEY ("proyectoId") REFERENCES "Proyecto"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Costo" ADD CONSTRAINT "Costo_empresaId_fkey" FOREIGN KEY ("empresaId") REFERENCES "Empresa"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Costo" ADD CONSTRAINT "Costo_proyectoId_fkey" FOREIGN KEY ("proyectoId") REFERENCES "Proyecto"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Costo" ADD CONSTRAINT "Costo_colaboradorId_fkey" FOREIGN KEY ("colaboradorId") REFERENCES "Colaborador"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UnidadProduccion" ADD CONSTRAINT "UnidadProduccion_proyectoId_fkey" FOREIGN KEY ("proyectoId") REFERENCES "Proyecto"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AsignacionColaborador" ADD CONSTRAINT "AsignacionColaborador_unidadId_fkey" FOREIGN KEY ("unidadId") REFERENCES "UnidadProduccion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AsignacionColaborador" ADD CONSTRAINT "AsignacionColaborador_colaboradorId_fkey" FOREIGN KEY ("colaboradorId") REFERENCES "Colaborador"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AsignacionColaborador" ADD CONSTRAINT "AsignacionColaborador_costoId_fkey" FOREIGN KEY ("costoId") REFERENCES "Costo"("id") ON DELETE SET NULL ON UPDATE CASCADE;
