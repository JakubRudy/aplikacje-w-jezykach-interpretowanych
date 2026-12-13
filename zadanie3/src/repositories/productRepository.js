import { StatusCodes } from 'http-status-codes';
import { prisma } from '../config/prisma.js';
import { HttpError } from '../utils/httpError.js';

export const productRepository = {
  findAll() {
    return prisma.product.findMany({
      include: {
        category: { select: { name: true } },
      },
      orderBy: { id: 'asc' },
    });
  },

  findById(id) {
    return prisma.product.findUnique({
      where: { id },
      include: {
        category: { select: { name: true } },
      },
    });
  },

  create(data) {
    return prisma.product.create({
      data,
    });
  },

  update(id, data) {
    return prisma.product.update({
      where: { id },
      data,
    });
  },

  initialize(products) {
    return prisma.$transaction(async (tx) => {
      if ((await tx.product.count()) > 0) {
        throw new HttpError(StatusCodes.CONFLICT, 'Produkty są już zainicjalizowane.');
      }

      const categoryIds = [...new Set(products.map((product) => product.categoryId))];
      const categories = await tx.category.findMany({
        where: { id: { in: categoryIds } },
        select: { id: true },
      });
      const existingCategoryIds = new Set(categories.map((category) => category.id));
      const missingCategoryId = categoryIds.find((id) => !existingCategoryIds.has(id));
      if (missingCategoryId !== undefined) {
        throw new HttpError(
          StatusCodes.UNPROCESSABLE_ENTITY,
          `Kategoria o id ${missingCategoryId} nie istnieje.`,
          'category_id'
        );
      }

      const result = await tx.product.createMany({ data: products });
      return result.count;
    });
  },
};