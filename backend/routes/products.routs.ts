import { FastifyInstance } from 'fastify';
import { prisma } from '../prisma.js';
import { Prisma } from '../../generated/prisma/client.js';

interface ProductQuery {
    category_id?: string;
    product_id?: string;
    search?: string;
    sort?: 'asc' | 'desc';
    limit?: string;
}

export async function getProducts(fastify: FastifyInstance) {
    fastify.get<{Querystring: ProductQuery}>('/products', async (request, reply) => {
        const { product_id, category_id, search, sort, limit } = request.query;

        const limitNum = Math.min(100, Math.max(1, Number(limit) || 20));

        const where: Prisma.productWhereInput = {};

        if (product_id) {
            where.product_id = Number(product_id);
        }

        if (category_id) {
            where.category_id = Number(category_id);
        }

        if (search) {
            where.OR = [
                { name: { contains: search, mode: 'insensitive' } },
                { description: { contains: search, mode: 'insensitive' } },
            ];
        }

        const [products, total] = await Promise.all([
            prisma.product.findMany({
                where,
                include: {
                    brand: true,
                    category: true,
                },
                orderBy: {
                    price: sort === 'desc' ? 'desc' : 'asc',
                },
                take: limitNum,
            }),
            prisma.product.count({ where })
        ]);

        return { status: 'ok', data: products, total };
})}