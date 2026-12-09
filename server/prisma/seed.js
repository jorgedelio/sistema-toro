// Carga server/.env (el script corre con cwd = server/). Las variables ya definidas en
// el entorno tienen prioridad, así se puede apuntar a otra base desde la línea de comandos.
import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

// Seed inicial de Sistema Toro: 1 empresa, 1 admin y la configuración base.
// Idempotente: todo es upsert con `update: {}`, así que correrlo de nuevo no
// duplica filas NI pisa lo que se haya editado después desde la UI (datos de la
// empresa, contraseña del admin, tipo de cambio…).

const ADMIN_EMAIL = 'hola@torocontentfactory.com';

// La contraseña del admin nunca vive en el código: llega por variable de entorno.
// Se valida antes de abrir la conexión para fallar rápido y sin efectos parciales.
const passwordAdmin = process.env.SEED_ADMIN_PASSWORD;
if (!passwordAdmin || !passwordAdmin.trim()) {
  console.error(
    'Error: falta la variable de entorno SEED_ADMIN_PASSWORD.\n' +
    'Defínela con la contraseña inicial del administrador y vuelve a correr el seed, p. ej.:\n' +
    '  SEED_ADMIN_PASSWORD="…" npm run db:seed'
  );
  process.exit(1);
}

const prisma = new PrismaClient();

async function main() {
  // Configuración global
  const config = [
    { clave: 'tipoCambio', valor: '7.80' },
    { clave: 'umbralCaja', valor: '25000' },
  ];
  for (const c of config) {
    await prisma.configuracion.upsert({
      where: { clave: c.clave },
      update: {},
      create: c,
    });
  }

  // Usuario administrador inicial
  await prisma.usuario.upsert({
    where: { email: ADMIN_EMAIL },
    update: {},
    create: {
      nombre: 'Administrador',
      email: ADMIN_EMAIL,
      passwordHash: bcrypt.hashSync(passwordAdmin, 10),
      rol: 'ADMIN',
    },
  });

  // Empresa única. Los datos fiscales (NIT, régimen, dirección) quedan vacíos a
  // propósito: se completan en Configuración → Datos de Toro. La arquitectura
  // multiempresa se conserva en la base; la empresa ya no se elige en la UI.
  await prisma.empresa.upsert({
    where: { nombre: 'Toro Content Factory' },
    update: {},
    create: { nombre: 'Toro Content Factory', monedaBase: 'GTQ' },
  });

  console.log(`Seed completado: empresa "Toro Content Factory", usuario admin (${ADMIN_EMAIL}) y configuración.`);
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
