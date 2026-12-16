import 'dotenv/config';
import { prisma } from './prisma.js';
import { buildApp } from './app.js'

const PORT = Number(process.env.PORT) || 3000
const fastify = buildApp()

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