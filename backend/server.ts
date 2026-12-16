import 'dotenv/config';
import Fastify, { FastifyReply, FastifyRequest } from 'fastify';
import cors from '@fastify/cors';
import { prisma } from './prisma.js';

import { productRoutes } from './routes/products.routes.js';
import { supplyRoutes } from './routes/supply.routes.js';
import { usersRoutes } from './routes/users.routes.js'
import { analyticsRoutes } from './routes/analytics.routes.js';
import { stockRoutes } from './routes/stock.routes.js';

const PORT = Number(process.env.PORT) || 3000

const fastify = Fastify({ logger: true });
await fastify.register(cors, {
    origin: true,
});

await fastify.register(productRoutes);
await fastify.register(supplyRoutes);
await fastify.register(usersRoutes);
await fastify.register(stockRoutes);
await fastify.register(analyticsRoutes);

fastify.get('/health', async () => {
    await prisma.$queryRaw`SELECT 1`;
    return { status: 'ok', database: 'connected' };
});

const shutdown = async () => {
    await prisma.$disconnect();
    await fastify.close();
    process.exit(0);
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

try {
    await fastify.listen({ port: PORT, host: '0.0.0.0' });
} catch (err) {
    fastify.log.error(err);
    await prisma.$disconnect();
    process.exit(1);
}   