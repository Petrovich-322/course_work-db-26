import { FastifyInstance } from 'fastify';
import { prisma } from '../prisma.js';
import { Prisma } from '../../generated/prisma/client.js';

interface ProductQuery {
  category_id?: string;
}

export async function getProducts(fastify: FastifyInstance) {
    fastify.get<{Querystring: ProductQuery}>('/products', async (request, reply) => {

    console.log('Request query:', request.query);
    return { status: 'ok', 'request': request.query};
})}