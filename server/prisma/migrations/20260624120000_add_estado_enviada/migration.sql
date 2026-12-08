-- Agrega el estado ENVIADA al enum EstadoCuota, entre PENDIENTE y PAGADA.
ALTER TYPE "EstadoCuota" ADD VALUE IF NOT EXISTS 'ENVIADA' BEFORE 'PAGADA';
