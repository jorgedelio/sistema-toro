-- API keys del servidor MCP (BI de solo lectura); el token se guarda hasheado.

-- CreateTable
CREATE TABLE "ApiKeyMcp" (
    "id" TEXT NOT NULL,
    "usuarioId" INTEGER NOT NULL,
    "nombre" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "activa" BOOLEAN NOT NULL DEFAULT true,
    "ultimoUso" TIMESTAMP(3),
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "eliminado" BOOLEAN NOT NULL DEFAULT false,
    "fechaEliminacion" TIMESTAMP(3),
    "eliminadoPor" TEXT,

    CONSTRAINT "ApiKeyMcp_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ApiKeyMcp_tokenHash_key" ON "ApiKeyMcp"("tokenHash");

-- AddForeignKey
ALTER TABLE "ApiKeyMcp" ADD CONSTRAINT "ApiKeyMcp_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "Usuario"("id") ON DELETE CASCADE ON UPDATE CASCADE;
