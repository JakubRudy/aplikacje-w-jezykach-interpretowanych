import { prisma } from '../config/prisma.js';

export const orderStatusRepository = {
  findAll() {
    return prisma.orderStatus.findMany({
      select: { id: true, name: true },
      orderBy: { id: 'asc' },
    });
  },

  findById(id) {
    return prisma.orderStatus.findUnique({
      where: { id },
    });
  },

  findByName(name) {
    return prisma.orderStatus.findUnique({
      where: { name },
    });
  },
};