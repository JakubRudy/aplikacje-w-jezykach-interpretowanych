import { prisma } from '../config/prisma.js';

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
};