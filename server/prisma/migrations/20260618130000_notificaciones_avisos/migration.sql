-- Campos de control para no repetir avisos de notificación por correo.
ALTER TABLE "CuotaPago" ADD COLUMN "avisoVencidaEnviado" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Cotizacion" ADD COLUMN "avisoSeguimiento" INTEGER NOT NULL DEFAULT 0;
