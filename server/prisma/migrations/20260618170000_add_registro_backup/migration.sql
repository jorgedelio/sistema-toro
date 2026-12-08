-- CreateTable
CREATE TABLE "RegistroBackup" (
    "id" TEXT NOT NULL,
    "fecha" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ok" BOOLEAN NOT NULL,
    "horasDesdeUltimoBackup" DOUBLE PRECISION,
    "ultimoBackup" TIMESTAMP(3),
    "mensaje" TEXT NOT NULL,

    CONSTRAINT "RegistroBackup_pkey" PRIMARY KEY ("id")
);
