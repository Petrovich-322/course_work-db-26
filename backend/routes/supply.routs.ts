import { FastifyInstance } from 'fastify';
import { prisma } from '../prisma.js';
import { Prisma, supply_status, } from '../../generated/prisma/client.js';
import { AppError } from '../errors/error.js';

interface CreateSupplyOrderBody {
    supplier_id: number;
    location_id: number;
    user_id: number;
    product_id: number;
    quantity: number;
}

interface GetSupplyOrderQuery {
    supply_order_id?: number
    status?: supply_status;
    location_id?: number;
    user_id?: number;
    limit?: number;
    sort?: 'asc' | 'desc';
}

interface SupplyOrderParams {
    id: string;
}

export async function supplyRoutes(fastify: FastifyInstance) {
    

///---------------------------------------POST----------------------------------------------------
   
    fastify.post<{ Body: CreateSupplyOrderBody }>('/supply-order', async (request, reply) => {
        const { 
            supplier_id, location_id, user_id, product_id, quantity  
        } = request.body;

        if (
            !Number.isInteger(supplier_id) ||
            !Number.isInteger(location_id) ||
            !Number.isInteger(user_id) ||
            !Number.isInteger(product_id) ||
            !Number.isInteger(quantity) ||
            quantity <= 0
        ) {
            throw new AppError(400, 'Invalid input data', 'ValidationError');
        }

        const createdOrder = await prisma.$transaction(async (tx) => {
            const user = await tx.users.findUnique(
                { where: { user_id } 
            });

            if (!user) 
            {
                throw new AppError(404, `User ${user_id} not found`, 'NotFoundError');
            }

            if (user.state !== 'working') 
            {
                throw new AppError(403, `User ${user_id} is not active`, 'ValidationError');
            }

            const rolse = ['admin', 'manager'];
            
            if (!rolse.includes(user.role)) 
            {
                throw new AppError(403, `User ${user_id} has no permission`, 'PermissionError');
            }

            const location = await tx.location.findUnique(
                { where: { location_id } 
            });

            if (!location)
            {
                throw new AppError(404, `Location ${location_id} not found`, 'NotFoundError');
            }

            if(location.status !== 'working')
            {
                throw new AppError(409, `Location ${location_id} is not active`, 'ValidationError');
            }

            const productSupplier = await tx.product_supplier.findUnique({
                where: { supplier_id_product_id: { supplier_id, product_id } }
            });

            if(!productSupplier)
            {
                throw new AppError(
                    409, 
                    `Product ${product_id} is not supplied by Supplier ${supplier_id}`, 
                    'NotFoundError'
                );        
            }

            const order = await tx.supply_order.create({
                data: {
                    supplier_id,
                    location_id,
                    user_id,
                    product_id,
                    quantity,
                    status: 'pending',
                },
                include: {
                    supplier: true,
                    location: { include: { city: true } },
                    users: {
                        select: { user_id: true, name: true, role: true, state: true }
                    },
                    product: { include: { brand: true, category: true }}
                }
            });

            return order;  
        });

        return reply.status(201).send(createdOrder);
    });



///---------------------------------------GET----------------------------------------------------
   


    fastify.get<{ Querystring: GetSupplyOrderQuery }>('/supply-order', async (request, reply) => {
        const { 
            supply_order_id, status, location_id, user_id, limit, sort
        } = request.query;

        const limitNum = Math.min(100, Math.max(1, Number(limit) || 20));

        const where: Prisma.supply_orderWhereInput = {};

        if(supply_order_id)
        {
            where.supply_order_id = Number(supply_order_id);
        }

        if(location_id)
        {
            where.location_id = Number(location_id);
        }

        if(user_id)
        {
            where.user_id = Number(user_id);
        }

        if(status)
        {
            where.status = status;
        }

        const [stocks, total] = await Promise.all([
            prisma.supply_order.findMany({
                where,
                include: {
                    location: {
                        include: { city: true }
                    },
                    users: {
                        select: { user_id: true, name: true, role: true, state: true }
                    },
                    supplier: true,
                    product: {
                        include: { category: true, brand: true }
                    }
                },
                orderBy: {
                    supply_order_id: sort === 'desc' ? 'desc' : 'asc',
                },
                take: limitNum,
            }),
            
            prisma.supply_order.count({ where })
        ]);

        return {
            data: stocks,
            meta: { total, limit: limitNum }
        };
    });


///---------------------------------------Delete----------------------------------------------------
   


    fastify.delete<{ Params: SupplyOrderParams }>('/supply-order/:id', async (request, reply) => {
        const supplyOrderId = Number(request.params.id);

        if(!supplyOrderId || supplyOrderId <= 0)
        {
            throw new AppError(400, 'invalid supply order id', 'ValidationError');
        }

        const deletedOrder = await prisma.$transaction(async (tx) => {
            const lockedOrders = await tx.$queryRaw<
            Array<{
                supply_order_id: number;
                location_id: number;
                product_id: number;
                quantity: number;
                status: supply_status;
            }>>
            `
                SELECT supply_order_id, location_id, product_id, quantity, status
                FROM supply_order
                WHERE supply_order_id = ${supplyOrderId}
                FOR UPDATE
            `;

            const order = lockedOrders[0];

            if (!order) {
                throw new AppError(404, `Order ${supplyOrderId} not founded`, 'NotFoundError');
            }

            if (order.status === 'delivered') {
                const lockedStock = await tx.$queryRaw<Array<{ quantity: number }>>
                `
                    SELECT quantity
                    FROM stock
                    WHERE location_id = ${order.location_id}
                    AND product_id = ${order.product_id}
                    FOR UPDATE
                `;

                const currentStock = lockedStock[0];

                if (!currentStock)
                {
                    throw new AppError(
                        404, 
                        `Stock ${order.location_id}_${order.product_id} not founded`, 
                        'NotFoundError'
                    );
                } 

                if (currentStock.quantity < order.quantity) 
                {
                    throw new AppError(
                        409, 
                        `Delete impossible, quantity is not enough (${currentStock.quantity} < ${order.quantity})`, 
                        'BusinessConflictError'
                    );
                }

                await tx.stock.update({
                    where: {
                        location_id_product_id: { location_id: order.location_id, product_id: order.product_id },
                    },
                    data: {
                        quantity: { decrement: order.quantity },
                    },
                });
            }

            return tx.supply_order.delete({
                where: { supply_order_id: supplyOrderId },
            });
        });
        
        return reply.status(200).send({
            message: 'Supply Order deleted',
            deletedOrder
        });
    });

    

///---------------------------------------Update----------------------------------------------------
   


    fastify.patch<{ Params: SupplyOrderParams }>('/supply-order/:id/receive', async (request, reply) => {
        const supplyOrderId = Number(request.params.id);

        if(!supplyOrderId || supplyOrderId <= 0)
        {
            throw new AppError(400, 'invalid supply order id', 'ValidationError');
        }

        const deliveredOrder = await prisma.$transaction(async (tx) => {
            const lockedRows = await tx.$queryRaw<
            Array<{
                supply_order_id: number;
                location_id: number;
                product_id: number;
                quantity: number;
                status: supply_status;
            }>>
            `
                SELECT supply_order_id, location_id, product_id, quantity, status
                FROM supply_order
                WHERE supply_order_id = ${supplyOrderId}
                FOR UPDATE
            `;

            const order = lockedRows[0];

            if (!order) {
                throw new AppError(404, `Order ${supplyOrderId} not founded`, 'NotFoundError');
            }

            if (order.status !== 'pending') {
                throw new AppError(
                    409,
                    `Supply order=${supplyOrderId} invalid status to accept: "${order.status}"`,
                    'BusinessConflictError'
                );
            }

            const updatedOrder = await tx.supply_order.update({
                where: { supply_order_id: supplyOrderId },
                data: { status: 'delivered' },
            });

            await tx.stock.upsert({
                where: {
                    location_id_product_id: { 
                        location_id: order.location_id, 
                        product_id: order.product_id 
                    }
                },
                update: {
                    quantity: { increment: order.quantity },
                },
                create: {
                    location_id: order.location_id,
                    product_id: order.product_id,
                    quantity: order.quantity,
                },
            });

            return updatedOrder;
        });

        return reply.status(200).send({
            message: 'Supply order updated',
            deliveredOrder
        });
    });
};
