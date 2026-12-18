import Fastify from 'fastify';
import cors from '@fastify/cors';
import { prisma } from './prisma.js';

import { productRoutes } from './routes/products.routes.js';
import { supplyRoutes } from './routes/supply.routes.js';
import { usersRoutes } from './routes/users.routes.js';
import { analyticsRoutes } from './routes/analytics.routes.js';
import { stockRoutes } from './routes/stock.routes.js';
import { locationRoutes } from './routes/location.routes.js';
import { suppliersRoutes } from './routes/suppliers.routes.js';

export function buildApp() {
    const fastify = Fastify({
        logger: process.env.NODE_ENV !== 'test',
    });

    fastify.register(cors, {
        origin: true,
    });

    fastify.register(productRoutes);
    fastify.register(supplyRoutes);
    fastify.register(usersRoutes);
    fastify.register(stockRoutes);
    fastify.register(locationRoutes);
    fastify.register(suppliersRoutes);
    fastify.register(analyticsRoutes);
    
    return fastify;
}
