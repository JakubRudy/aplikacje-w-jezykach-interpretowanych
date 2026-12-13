import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';

const adapter = new PrismaPg({
  connectionString: process.env.DATABASE_URL,
});

const prisma = new PrismaClient({ adapter });

async function main() {
  const clientPassword = process.env.DEMO_CLIENT_PASSWORD;
  const staffPassword = process.env.DEMO_STAFF_PASSWORD;
  if (!clientPassword || !staffPassword) {
    throw new Error('Ustaw DEMO_CLIENT_PASSWORD i DEMO_STAFF_PASSWORD przed seedowaniem.');
  }

  await prisma.category.createMany({
    data: [
      { name: 'Elektronika' },
      { name: 'Książki' },
      { name: 'Odzież' },
      { name: 'Dom i ogród' },
    ],
    skipDuplicates: true,
  });

  await prisma.orderStatus.createMany({
    data: [
      { name: 'NIEZATWIERDZONE' },
      { name: 'ZATWIERDZONE' },
      { name: 'ANULOWANE' },
      { name: 'ZREALIZOWANE' },
    ],
    skipDuplicates: true,
  });

  const clientRole = await prisma.role.upsert({
    where: { name: 'KLIENT' },
    create: { name: 'KLIENT' },
    update: {},
  });
  const staffRole = await prisma.role.upsert({
    where: { name: 'PRACOWNIK' },
    create: { name: 'PRACOWNIK' },
    update: {},
  });

  await prisma.user.upsert({
    where: { login: 'klient' },
    create: {
      login: 'klient',
      username: 'klient',
      email: 'klient@example.com',
      passwordHash: await bcrypt.hash(clientPassword, 12),
      roleId: clientRole.id,
    },
    update: {
      passwordHash: await bcrypt.hash(clientPassword, 12),
      roleId: clientRole.id,
    },
  });
  await prisma.user.upsert({
    where: { login: 'pracownik' },
    create: {
      login: 'pracownik',
      username: 'pracownik',
      email: 'pracownik@example.com',
      passwordHash: await bcrypt.hash(staffPassword, 12),
      roleId: staffRole.id,
    },
    update: {
      passwordHash: await bcrypt.hash(staffPassword, 12),
      roleId: staffRole.id,
    },
  });
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });