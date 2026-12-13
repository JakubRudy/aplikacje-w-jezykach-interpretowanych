import { StatusCodes } from 'http-status-codes';
import { opinionRepository } from '../repositories/opinionRepository.js';
import { orderRepository } from '../repositories/orderRepository.js';
import { HttpError } from '../utils/httpError.js';
import { parsePositiveIntId } from '../utils/validators.js';

const REVIEWABLE_STATUSES = new Set(['ANULOWANE', 'ZREALIZOWANE']);

function formatOpinion(opinion) {
  return {
    id: opinion.id,
    order_id: opinion.orderId,
    rating: opinion.rating,
    content: opinion.content,
    created_at: opinion.createdAt,
  };
}

async function findAccessibleOrder(rawId, auth) {
  const id = parsePositiveIntId(rawId, 'id', 'zamówienia');
  const order = await orderRepository.findById(id);
  if (!order) {
    throw new HttpError(StatusCodes.NOT_FOUND, `Zamówienie o id ${id} nie istnieje.`);
  }
  if (auth.role === 'KLIENT' && order.userId !== auth.id) {
    throw new HttpError(StatusCodes.FORBIDDEN, 'Możesz uzyskać dostęp wyłącznie do własnych zamówień.');
  }
  return order;
}

export const opinionService = {
  async getByOrderId(rawId, auth) {
    const order = await findAccessibleOrder(rawId, auth);
    const opinion = await opinionRepository.findByOrderId(order.id);
    if (!opinion) {
      throw new HttpError(StatusCodes.NOT_FOUND, 'Do tego zamówienia nie dodano jeszcze opinii.');
    }
    return formatOpinion(opinion);
  },

  async create(rawId, payload, auth) {
    if (auth.role !== 'KLIENT') {
      throw new HttpError(StatusCodes.FORBIDDEN, 'Opinię może dodać wyłącznie klient.');
    }
    const order = await findAccessibleOrder(rawId, auth);
    if (!REVIEWABLE_STATUSES.has(order.status.name)) {
      throw new HttpError(
        StatusCodes.CONFLICT,
        'Opinię można dodać wyłącznie do zamówienia anulowanego lub zrealizowanego.'
      );
    }

    const { rating, content } = payload;
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      throw new HttpError(StatusCodes.UNPROCESSABLE_ENTITY, 'Ocena musi być liczbą całkowitą od 1 do 5.', 'rating');
    }
    if (typeof content !== 'string' || content.trim() === '' || content.trim().length > 5000) {
      throw new HttpError(
        StatusCodes.UNPROCESSABLE_ENTITY,
        'Treść opinii jest wymagana i może mieć maksymalnie 5000 znaków.',
        'content'
      );
    }

    if (await opinionRepository.findByOrderId(order.id)) {
      throw new HttpError(StatusCodes.CONFLICT, 'Do tego zamówienia dodano już opinię.');
    }

    try {
      const opinion = await opinionRepository.create({
        orderId: order.id,
        rating,
        content: content.trim(),
      });
      return formatOpinion(opinion);
    } catch (error) {
      if (error?.code === 'P2002') {
        throw new HttpError(StatusCodes.CONFLICT, 'Do tego zamówienia dodano już opinię.');
      }
      throw error;
    }
  },
};
