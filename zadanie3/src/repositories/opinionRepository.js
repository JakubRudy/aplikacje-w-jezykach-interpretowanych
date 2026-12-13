import { prisma } from '../config/prisma.js';

export const opinionRepository = {
  findByOrderId(orderId) {
    return prisma.opinion.findUnique({ where: { orderId } });
  },

  create(data) {
    return prisma.opinion.create({ data });
  },
};
