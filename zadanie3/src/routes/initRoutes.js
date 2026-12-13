import { Router } from 'express';
import { StatusCodes } from 'http-status-codes';
import { authenticate, requireRole } from '../middlewares/auth.js';
import { initService } from '../services/initService.js';

const router = Router();

router.post('/', authenticate, requireRole('PRACOWNIK'), async (req, res, next) => {
  try {
    const result = await initService.initialize(req.body, req.get('content-type'));
    res.status(StatusCodes.OK).json(result);
  } catch (err) {
    next(err);
  }
});

export default router;
