import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';

const adapter = new PrismaPg({
  connectionString: process.env.DATABASE_URL,
});

const prisma = new PrismaClient({ adapter });

const demoProducts = [
  {
    name: 'Demo: Słuchawki bezprzewodowe',
    description: 'Lekkie słuchawki Bluetooth z mikrofonem i etui ładującym.',
    unitPrice: 149.9,
    unitWeight: 0.24,
    categoryName: 'Elektronika',
  },
  {
    name: 'Demo: Mysz bezprzewodowa',
    description: 'Ergonomiczna mysz bezprzewodowa do pracy i nauki.',
    unitPrice: 69.9,
    unitWeight: 0.12,
    categoryName: 'Elektronika',
  },
  {
    name: 'Demo: Głośnik Bluetooth',
    description: 'Kompaktowy głośnik Bluetooth z wbudowanym akumulatorem.',
    unitPrice: 119.0,
    unitWeight: 0.48,
    categoryName: 'Elektronika',
  },
  {
    name: 'Demo: Kubek ceramiczny',
    description: 'Ceramiczny kubek do codziennej kawy lub herbaty.',
    unitPrice: 39.9,
    unitWeight: 0.35,
    categoryName: 'Dom i ogród',
  },
  {
    name: 'Demo: Notes A5',
    description: 'Praktyczny notes w formacie A5 do notatek i planowania.',
    unitPrice: 24.5,
    unitWeight: 0.22,
    categoryName: 'Książki',
  },
  {
    name: 'Demo: Atlas świata',
    description: 'Ilustrowany atlas z mapami państw i krótkimi opisami regionów.',
    unitPrice: 54.9,
    unitWeight: 0.82,
    categoryName: 'Książki',
  },
  {
    name: 'Demo: T-shirt bawełniany',
    description: 'Wygodny, bawełniany T-shirt o klasycznym kroju.',
    unitPrice: 49.9,
    unitWeight: 0.18,
    categoryName: 'Odzież',
  },
  {
    name: 'Demo: Bluza z kapturem',
    description: 'Miękka bluza z kapturem i kieszenią typu kangurka.',
    unitPrice: 129.9,
    unitWeight: 0.62,
    categoryName: 'Odzież',
  },
  {
    name: 'Demo: Czapka zimowa',
    description: 'Ciepła, elastyczna czapka na chłodniejsze dni.',
    unitPrice: 34.9,
    unitWeight: 0.09,
    categoryName: 'Odzież',
  },
  {
    name: 'Demo: Lampka biurkowa LED',
    description: 'Regulowana lampka LED do biurka z kilkoma poziomami jasności.',
    unitPrice: 89.9,
    unitWeight: 0.75,
    categoryName: 'Dom i ogród',
  },
  {
    name: 'Demo: Doniczka ceramiczna',
    description: 'Prosta ceramiczna doniczka pasująca do domowych roślin.',
    unitPrice: 44.9,
    unitWeight: 0.9,
    categoryName: 'Dom i ogród',
  },
  {
    name: 'Demo: Zestaw narzędzi ogrodowych',
    description: 'Podstawowy zestaw narzędzi do pielęgnacji roślin i rabat.',
    unitPrice: 79.9,
    unitWeight: 1.1,
    categoryName: 'Dom i ogród',
  },
];

async function main() {
  for (const product of demoProducts) {
    const category = await prisma.category.findUnique({
      where: { name: product.categoryName },
    });
    if (!category) {
      throw new Error(`Brak wymaganej kategorii "${product.categoryName}".`);
    }

    const data = {
      name: product.name,
      description: product.description,
      unitPrice: product.unitPrice,
      unitWeight: product.unitWeight,
      categoryId: category.id,
    };
    const existing = await prisma.product.findFirst({
      where: { name: product.name },
    });

    if (existing) {
      await prisma.product.update({ where: { id: existing.id }, data });
    } else {
      await prisma.product.create({ data });
    }
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
