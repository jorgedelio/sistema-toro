import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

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
    where: { email: 'hola@delio.co' },
    update: {},
    create: {
      nombre: 'Jorge Delio',
      email: 'hola@delio.co',
      passwordHash: bcrypt.hashSync('delio2026', 10),
      rol: 'ADMIN',
    },
  });

  // Las 4 empresas
  const empresas = [
    { nombre: 'Universo Podcast', monedaBase: 'GTQ', regimenFiscal: 'Opcional simplificado (ISR 5%)', notas: 'Productora de podcasts — ingresos por proyecto' },
    { nombre: 'Delio', monedaBase: 'GTQ', regimenFiscal: 'Opcional simplificado (ISR 5%)', notas: 'Agencia de contenido y RRSS — recurrente + proyecto' },
    { nombre: 'Guatecosas', monedaBase: 'GTQ', regimenFiscal: 'Opcional simplificado (ISR 5%)', notas: 'Comisión sobre ventas — variable' },
    { nombre: 'Casa Delio', monedaBase: 'USD', regimenFiscal: 'Opcional simplificado (ISR 5%)', notas: 'Renta corta Airbnb — en USD' },
  ];
  for (const e of empresas) {
    await prisma.empresa.upsert({ where: { nombre: e.nombre }, update: {}, create: e });
  }

  console.log('Seed completado: 4 empresas, usuario admin (hola@delio.co / delio2026) y configuración.');
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
