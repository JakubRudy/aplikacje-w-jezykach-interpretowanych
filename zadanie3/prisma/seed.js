import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';

const adapter = new PrismaPg({
  connectionString: process.env.DATABASE_URL,
});

const prisma = new PrismaClient({ adapter });

async function main() {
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
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });