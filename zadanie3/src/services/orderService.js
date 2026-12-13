import { StatusCodes } from 'http-status-codes';
import { orderRepository } from '../repositories/orderRepository.js';
import { orderStatusRepository } from '../repositories/orderStatusRepository.js';
import { HttpError } from '../utils/httpError.js';
import { parsePositiveIntId, isValidEmail, isValidPhone } from '../utils/validators.js';

const ALLOWED_STATUS_TRANSITIONS = {
  NIEZATWIERDZONE: ['ZATWIERDZONE', 'ANULOWANE'],
  ZATWIERDZONE: ['ZREALIZOWANE', 'ANULOWANE'],
  ANULOWANE: [],
  ZREALIZOWANE: [],
};

function formatOrder(order) {
  const formattedItems = (order.items || []).map((item) => ({
    id: item.id,
    product_id: item.productId,
    ...(item.product && { product_name: item.product.name }),
    quantity: item.quantity,
    unit_price: item.unitPrice,
  }));

  const totalPrice = (order.items || [])
    .reduce((sum, item) => sum + Number(item.unitPrice) * item.quantity, 0)
    .toFixed(2);

  return {
    id: order.id,
    created_at: order.createdAt,
    approved_at: order.approvedAt,
    status_id: order.statusId,
    ...(order.status && { status_name: order.status.name }),
    username: order.username,
    email: order.email,
    phone: order.phone,
    total_price: totalPrice,
    items: formattedItems,
  };
}

export const orderService = {
  async getOrders(query) {
    const where = {};

    if (query.status !== undefined) {
      const statusId = Number(query.status);
      if (!Number.isInteger(statusId) || statusId <= 0) {
        throw new HttpError(
          StatusCodes.BAD_REQUEST,
          'Parametr status musi być dodatnią liczbą całkowitą (identyfikatorem stanu).',
          'status'
        );
      }
      where.statusId = statusId;
    }

    if (query.username !== undefined) {
      if (typeof query.username !== 'string' || query.username.trim() === '') {
        throw new HttpError(
          StatusCodes.BAD_REQUEST,
          'Parametr username nie może być pusty.',
          'username'
        );
      }
      where.username = query.username.trim();
    }

    const orders = await orderRepository.findMany(where);
    return orders.map(formatOrder);
  },

  async getOrderById(rawId) {
    const id = parsePositiveIntId(rawId, 'id', 'zamówienia');
    const order = await orderRepository.findById(id);

    if (!order) {
      throw new HttpError(StatusCodes.NOT_FOUND, `Zamówienie o id ${id} nie istnieje.`);
    }

    return formatOrder(order);
  },

  async createOrder(payload) {
    const { username, email, phone, items } = payload;

    if (typeof username !== 'string' || username.trim() === '' || username.trim().length > 100) {
      throw new HttpError(
        StatusCodes.UNPROCESSABLE_ENTITY,
        'Nazwa użytkownika jest wymagana i może mieć maksymalnie 100 znaków.',
        'username'
      );
    }

    if (!isValidEmail(email)) {
      throw new HttpError(
        StatusCodes.UNPROCESSABLE_ENTITY,
        'Wymagany jest poprawny adres e-mail.',
        'email'
      );
    }

    if (!isValidPhone(phone)) {
      throw new HttpError(
        StatusCodes.UNPROCESSABLE_ENTITY,
        'Wymagany jest poprawny numer telefonu (od 7 do 15 cyfr).',
        'phone'
      );
    }

    if (!Array.isArray(items) || items.length === 0) {
      throw new HttpError(
        StatusCodes.UNPROCESSABLE_ENTITY,
        'Zamówienie musi zawierać co najmniej jedną pozycję.',
        'items'
      );
    }

    const quantitiesByProductId = new Map();

    for (const item of items) {
      if (!item || typeof item !== 'object') {
        throw new HttpError(
          StatusCodes.UNPROCESSABLE_ENTITY,
          'Każda pozycja zamówienia musi być poprawnym obiektem.',
          'items'
        );
      }

      if (!Number.isInteger(item.product_id) || item.product_id <= 0) {
        throw new HttpError(
          StatusCodes.UNPROCESSABLE_ENTITY,
          'Każda pozycja musi zawierać poprawny identyfikator produktu (product_id).',
          'items'
        );
      }

      if (!Number.isInteger(item.quantity) || item.quantity <= 0) {
        throw new HttpError(
          StatusCodes.UNPROCESSABLE_ENTITY,
          'Liczba sztuk towaru (quantity) musi być dodatnią liczbą całkowitą.',
          'items'
        );
      }

      const prevQty = quantitiesByProductId.get(item.product_id) || 0;
      quantitiesByProductId.set(item.product_id, prevQty + item.quantity);
    }

    const itemsWithQty = Array.from(quantitiesByProductId.entries()).map(([productId, quantity]) => ({
      productId,
      quantity,
    }));

    const createdOrder = await orderRepository.createWithFrozenPrices({
      username: username.trim(),
      email: email.trim(),
      phone: phone.trim(),
      itemsWithQty,
    });

    return formatOrder(createdOrder);
  },

  async changeOrderStatus(rawId, payload) {
    const id = parsePositiveIntId(rawId, 'id', 'zamówienia');
    const { status_id, status } = payload;

    let targetStatus = null;

    if (status_id !== undefined) {
      if (!Number.isInteger(status_id) || status_id <= 0) {
        throw new HttpError(
          StatusCodes.UNPROCESSABLE_ENTITY,
          'Identyfikator stanu (status_id) musi być dodatnią liczbą całkowitą.',
          'status_id'
        );
      }
      targetStatus = await orderStatusRepository.findById(status_id);
      if (!targetStatus) {
        throw new HttpError(
          StatusCodes.UNPROCESSABLE_ENTITY,
          `Stan zamówienia o id ${status_id} nie istnieje.`,
          'status_id'
        );
      }
    } else if (status !== undefined) {
      if (typeof status !== 'string' || status.trim() === '') {
        throw new HttpError(
          StatusCodes.UNPROCESSABLE_ENTITY,
          'Nazwa stanu zamówienia (status) nie może być pusta.',
          'status'
        );
      }
      targetStatus = await orderStatusRepository.findByName(status.trim().toUpperCase());
      if (!targetStatus) {
        throw new HttpError(
          StatusCodes.UNPROCESSABLE_ENTITY,
          `Stan zamówienia "${status}" nie istnieje.`,
          'status'
        );
      }
    } else {
      throw new HttpError(
        StatusCodes.UNPROCESSABLE_ENTITY,
        'Wymagane jest podanie docelowego stanu zamówienia (pole status_id lub status).',
        'status_id'
      );
    }

    const existingOrder = await orderRepository.findById(id);
    if (!existingOrder) {
      throw new HttpError(StatusCodes.NOT_FOUND, `Zamówienie o id ${id} nie istnieje.`);
    }

    const currentStatusName = existingOrder.status.name;
    const targetStatusName = targetStatus.name;
    const allowedNext = ALLOWED_STATUS_TRANSITIONS[currentStatusName] || [];

    if (!allowedNext.includes(targetStatusName)) {
      const detail =
        allowedNext.length === 0
          ? `Stan "${currentStatusName}" jest stanem końcowym i nie można go zmienić.`
          : `Niedozwolona zmiana stanu zamówienia z "${currentStatusName}" na "${targetStatusName}".`;

      throw new HttpError(StatusCodes.CONFLICT, detail, 'status_id');
    }

    const updatedOrder = await orderRepository.updateStatus(id, {
      statusId: targetStatus.id,
      approvedAt: targetStatusName === 'ZATWIERDZONE' ? new Date() : undefined,
    });

    return formatOrder(updatedOrder);
  },
};