import { Router } from 'express';
import { StatusCodes } from 'http-status-codes';
import { authService } from '../services/authService.js';

const router = Router();

router.post('/', async (req, res, next) => {
  try {
    const result = await authService.login(req.body ?? {});
    res.status(StatusCodes.OK).json(result);
  } catch (err) {
    next(err);
  }
});

export default router;
