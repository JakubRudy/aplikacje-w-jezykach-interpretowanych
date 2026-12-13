import { StatusCodes } from 'http-status-codes';
import { prisma } from '../config/prisma.js';
import { HttpError } from '../utils/httpError.js';

const ORDER_INCLUDE = {
  status: { select: { name: true } },
  items: {
    include: { product: { select: { name: true } } },
    orderBy: { id: 'asc' },
  },
};

export const orderRepository = {
  findMany(where = {}) {
    return prisma.order.findMany({
      where,
      include: ORDER_INCLUDE,
      orderBy: { id: 'asc' },
    });
  },

  findById(id) {
    return prisma.order.findUnique({
      where: { id },
      include: ORDER_INCLUDE,
    });
  },

  createWithFrozenPrices({ username, email, phone, userId, itemsWithQty }) {
    const productIds = itemsWithQty.map((item) => item.productId);

    return prisma.$transaction(async (tx) => {
      const initialStatus = await tx.orderStatus.findUnique({
        where: { name: 'NIEZATWIERDZONE' },
      });

      if (!initialStatus) {
        throw new Error('Brak zdefiniowanego stanu początkowego NIEZATWIERDZONE w bazie danych.');
      }

      const products = await tx.product.findMany({
        where: { id: { in: productIds } },
        select: { id: true, unitPrice: true },
      });

      const priceByProductId = new Map(products.map((p) => [p.id, p.unitPrice]));

      for (const productId of productIds) {
        if (!priceByProductId.has(productId)) {
          throw new HttpError(
            StatusCodes.UNPROCESSABLE_ENTITY,
            `Produkt o id ${productId} nie istnieje w bazie danych.`,
            'items'
          );
        }
      }

      return tx.order.create({
        data: {
          username,
          email,
          phone,
          userId,
          statusId: initialStatus.id,
          items: {
            create: itemsWithQty.map(({ productId, quantity }) => ({
              productId,
              quantity,
              unitPrice: priceByProductId.get(productId),
            })),
          },
        },
        include: ORDER_INCLUDE,
      });
    });
  },

  updateStatus(id, { statusId, approvedAt }) {
    return prisma.order.update({
      where: { id },
      data: {
        statusId,
        ...(approvedAt !== undefined && { approvedAt }),
      },
      include: ORDER_INCLUDE,
    });
  },
};