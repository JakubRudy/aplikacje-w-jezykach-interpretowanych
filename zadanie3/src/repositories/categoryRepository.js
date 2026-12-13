import { prisma } from '../config/prisma.js';

export const categoryRepository = {
  findAll() {
    return prisma.category.findMany({
      select: { id: true, name: true },
      orderBy: { id: 'asc' },
    });
  },

  findById(id) {
    return prisma.category.findUnique({
      where: { id },
      select: { id: true, name: true },
    });
  },
};