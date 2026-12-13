import { Router } from 'express';
import { StatusCodes } from 'http-status-codes';
import { productService } from '../services/productService.js';

const router = Router();

router.get('/', async (req, res, next) => {
  try {
    const products = await productService.getAllProducts();
    res.status(StatusCodes.OK).json(products);
  } catch (err) {
    next(err);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const product = await productService.getProductById(req.params.id);
    res.status(StatusCodes.OK).json(product);
  } catch (err) {
    next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const created = await productService.createProduct(req.body ?? {});
    res.status(StatusCodes.CREATED).json(created);
  } catch (err) {
    next(err);
  }
});

router.patch('/:id', async (req, res, next) => {
  try {
    const updated = await productService.updateProduct(req.params.id, req.body ?? {});
    res.status(StatusCodes.OK).json(updated);
  } catch (err) {
    next(err);
  }
});

export default router;