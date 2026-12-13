import { Router } from 'express';
import { StatusCodes } from 'http-status-codes';
import { orderStatusService } from '../services/orderStatusService.js';

const router = Router();

router.get('/', async (req, res, next) => {
  try {
    const statuses = await orderStatusService.getAllOrderStatuses();
    res.status(StatusCodes.OK).json(statuses);
  } catch (err) {
    next(err);
  }
});

export default router;