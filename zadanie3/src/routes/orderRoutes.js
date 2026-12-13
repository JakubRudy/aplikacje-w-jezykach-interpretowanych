import { Router } from 'express';
import { StatusCodes } from 'http-status-codes';
import { orderService } from '../services/orderService.js';

const router = Router();

router.get('/', async (req, res, next) => {
  try {
    const orders = await orderService.getOrders(req.query);
    res.status(StatusCodes.OK).json(orders);
  } catch (err) {
    next(err);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const order = await orderService.getOrderById(req.params.id);
    res.status(StatusCodes.OK).json(order);
  } catch (err) {
    next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const created = await orderService.createOrder(req.body ?? {});
    res.status(StatusCodes.CREATED).json(created);
  } catch (err) {
    next(err);
  }
});

router.patch('/:id/status', async (req, res, next) => {
  try {
    const updated = await orderService.changeOrderStatus(req.params.id, req.body ?? {});
    res.status(StatusCodes.OK).json(updated);
  } catch (err) {
    next(err);
  }
});

export default router;