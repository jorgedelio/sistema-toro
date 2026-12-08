-- CreateTable
CREATE TABLE "ContactoCliente" (
    "id" SERIAL NOT NULL,
    "clienteId" INTEGER NOT NULL,
    "nombre" TEXT NOT NULL,
    "correo" TEXT,
    "telefono" TEXT,
    "rol" TEXT,

    CONSTRAINT "ContactoCliente_pkey" PRIMARY KEY ("id")
);

-- AddForeignKey
ALTER TABLE "ContactoCliente" ADD CONSTRAINT "ContactoCliente_clienteId_fkey" FOREIGN KEY ("clienteId") REFERENCES "Cliente"("id") ON DELETE CASCADE ON UPDATE CASCADE;
