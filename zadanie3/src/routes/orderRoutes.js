import { Router } from 'express';
import { StatusCodes } from 'http-status-codes';
import { authenticate, requireRole } from '../middlewares/auth.js';
import { orderService } from '../services/orderService.js';
import { opinionService } from '../services/opinionService.js';

const router = Router();

router.get('/', authenticate, async (req, res, next) => {
  try {
    const orders = await orderService.getOrders(req.query, req.auth);
    res.status(StatusCodes.OK).json(orders);
  } catch (err) {
    next(err);
  }
});

router.get('/:id/opinions', authenticate, async (req, res, next) => {
  try {
    const opinion = await opinionService.getByOrderId(req.params.id, req.auth);
    res.status(StatusCodes.OK).json(opinion);
  } catch (err) {
    next(err);
  }
});

router.post('/:id/opinions', authenticate, requireRole('KLIENT'), async (req, res, next) => {
  try {
    const opinion = await opinionService.create(req.params.id, req.body ?? {}, req.auth);
    res.status(StatusCodes.CREATED).json(opinion);
  } catch (err) {
    next(err);
  }
});

router.get('/:id', authenticate, async (req, res, next) => {
  try {
    const order = await orderService.getOrderById(req.params.id, req.auth);
    res.status(StatusCodes.OK).json(order);
  } catch (err) {
    next(err);
  }
});

router.post('/', authenticate, requireRole('KLIENT'), async (req, res, next) => {
  try {
    const created = await orderService.createOrder(req.body ?? {}, req.auth);
    res.status(StatusCodes.CREATED).json(created);
  } catch (err) {
    next(err);
  }
});

router.patch('/:id/status', authenticate, requireRole('PRACOWNIK'), async (req, res, next) => {
  try {
    const updated = await orderService.changeOrderStatus(req.params.id, req.body ?? {});
    res.status(StatusCodes.OK).json(updated);
  } catch (err) {
    next(err);
  }
});

export default router;