import { FastifyInstance } from 'fastify';
import { prisma } from '../prisma.js';
import { Prisma, user_role } from '../../generated/prisma/client.js';

import { checkInt, validateInt, checkString, validateString } from '../parser.js';
import { AppError } from '../errors/error.js';

interface SellItem {
    product_id: number;
    quantity: number;
}

interface SellStockBody {
    location_id: number;
    user_id: number;
    productsList: SellItem[];
};

interface StockQuery {
    product_id?: string;
    location_id?: string;
    limit?: string;
}

export async function stockRoutes(fastify: FastifyInstance) {



    ///------------------------------------SELL-------------------------------------------------
    


    fastify.post<{ Body: SellStockBody }>('/stock/sell', async (request, reply) => {
        const { location_id, user_id, productsList } = request.body;
        
        validateInt(location_id, 'location_id');
        validateInt(user_id, 'user_id');

        if(!Array.isArray(productsList) || productsList.length === 0)
        {
            throw new AppError(400, `products list can't be empty`, 'ValidationError');
        }

        const products = new Map<number, number>();

        for(const product of productsList)
        {
            const productId = product.product_id;
            const productQuantity = product.quantity; 
            
            validateInt(productId, 'product_id');
            validateInt(productQuantity, 'product quantity');

            products.set(productId, (products.get(productId) ?? 0) + productQuantity);
        }

        const result = await prisma.$transaction( async (tx) => {
            const location = await tx.location.findUnique({
                where: { location_id }
            });

            if(!location)
            {
                throw new AppError(404, `Location ${location_id} not found`, 'NotFoundError');
            }

            if(location.type != 'store')
            {
                throw new AppError(409, `Location ${location_id} is not store`, 'BusinessConflictError');
            }

            const user = await tx.users.findUnique({
                where: { user_id },
                select: { role: true, state: true }
            });

            if(!user)
            {
                throw new AppError(404, `User ${user_id} not found`, 'NotFoundError');
            }

            if(user.role !== 'admin' && user.role !== 'cashier')
            {
                throw new AppError(403, `User role ${user.role} has no enough power`, 'PermissionError');
            }

            if(user.state != 'working')
            {
                throw new AppError(400, `User is not active, current user state: ${user.state}`, `BusinessConflictError`);
            }

            const updatedStocks = [];

            for(const [productId, productQuantity] of products.entries())
            {
                const updatedStock = await tx.stock.updateMany({
                    where: {
                        product_id: productId,
                        location_id,
                        quantity: { gte: productQuantity }
                    },
                    data: {
                        quantity: { decrement: productQuantity }
                    }
                });

                if(updatedStock.count === 0)
                {
                    throw new AppError(
                        409, 
                        `Product ${productId} has no enough stock to sell ${productQuantity} products`, 
                        'BusinessConflictError'
                    );
                }

                const finalStock = await tx.stock.findUnique({
                    where: { 
                        location_id_product_id: { product_id: productId, location_id }
                    },
                    include: {
                        product: { include: { brand: true, category: true } },
                    }
                });

                if(!finalStock)
                {
                    throw new AppError(404, 'Failed to properly operate/find stock', 'NotFoundError');
                }

                updatedStocks.push({
                    sold_quantity: productQuantity,
                    remaining_quantity: finalStock.quantity,
                    product: finalStock.product
                });
            }

            return {
                location_id,
                location_name: location.name,
                user_id: user_id,
                items: updatedStocks
            };
        });

        return result;
    });



    ///------------------------------------GET-------------------------------------------------


    fastify.get<{Querystring: StockQuery}>('/stock', async (request, reply) => {
        const { location_id, product_id, limit } = request.query;

        const limitNum = Math.min(100, Math.max(1, Number(limit) || 20));

        const where: Prisma.stockWhereInput = {};

        if(checkInt(location_id)) {
            where.location_id = Number(location_id);
        }

        if(checkInt(product_id)) {
            where.product_id = Number(product_id);
        }

        const [stock, total] = await Promise.all([
            prisma.stock.findMany({
                where,
                take: limitNum,
            }),
            prisma.stock.count({ where })
        ]);

        return { 
            data: stock, 
            meta: { total, limit: limitNum } 
        };        
    });
}