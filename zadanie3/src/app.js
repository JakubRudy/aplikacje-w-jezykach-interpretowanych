import express from 'express';
import categoryRoutes from './routes/categoryRoutes.js';
import productRoutes from './routes/productRoutes.js';
import orderStatusRoutes from './routes/orderStatusRoutes.js';
import orderRoutes from './routes/orderRoutes.js';
import authRoutes from './routes/authRoutes.js';
import initRoutes from './routes/initRoutes.js';
import { errorHandler } from './middlewares/errorHandler.js';

const app = express();

app.use(express.json());
app.use(express.text({ type: ['text/csv', 'application/csv'], limit: '1mb' }));

app.use('/login', authRoutes);
app.use('/init', initRoutes);
app.use('/categories', categoryRoutes);
app.use('/products', productRoutes);
app.use('/order-statuses', orderStatusRoutes);
app.use('/orders', orderRoutes);

app.use(errorHandler);

export default app;