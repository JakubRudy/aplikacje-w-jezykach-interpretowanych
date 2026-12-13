import { Router } from 'express';
import { StatusCodes } from 'http-status-codes';
import { categoryService } from '../services/categoryService.js';

const router = Router();

router.get('/', async (req, res, next) => {
  try {
    const categories = await categoryService.getAllCategories();
    res.status(StatusCodes.OK).json(categories);
  } catch (err) {
    next(err);
  }
});

export default router;