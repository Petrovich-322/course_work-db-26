import { FastifyInstance } from 'fastify';
import { prisma } from '../prisma.js';
import { Prisma, supply_status, } from '../../generated/prisma/client.js';
import { AppError } from '../errors/error.js';
import { validateInt, checkInt } from '../parser.js';

interface CreateSupplyOrderBody {
    supplier_id: number | null;
    source_location_id: number | null;
    location_id: number;
    user_id: number;
    product_id: number;
    quantity: number;
}

interface GetSupplyOrderQuery {
    supply_order_id?: string;
    status?: supply_status;
    source_location_id: string;
    location_id?: string;
    user_id?: string;
    limit?: string;
    sort?: 'asc' | 'desc';
}

interface SupplyOrderParams {
    id: string;
}

export async function supplyRoutes(fastify: FastifyInstance) {
    

///---------------------------------------POST----------------------------------------------------
   

    fastify.post<{ Body: CreateSupplyOrderBody }>('/supply-order', async (request, reply) => {
        const {
            supplier_id, source_location_id, quantity
        } = request.body;
        
        const location_id = validateInt(request.body.location_id, 'location_id');
        const user_id = validateInt(request.body.user_id, 'user_id');
        const product_id = validateInt(request.body.product_id, 'product_id');
        
        if(quantity <= 0) {
            throw new AppError(400, 'Quantity must be positive', 'ValidationError');
        }

        const isSupplier = (supplier_id && Number.isInteger(supplier_id) && supplier_id >= 0);
        const isSourceLocation = (
            source_location_id && 
            Number.isInteger(source_location_id) && 
            source_location_id >= 0
        );
        
        if(isSupplier && isSourceLocation)
        {
            throw new AppError(400, 'Both supplier and source was in the request', 'ValidationError');
        }

        if(!isSupplier && !isSourceLocation)
        {
            throw new AppError(400, 'In the request was no supplier and source', 'ValidationError');
        }

        if(isSourceLocation && source_location_id == location_id)
        {
            throw new AppError(400, 'Source location and destination location can`t be tha same place', 'ValidationError');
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
                throw new AppError(409, `User ${user_id} is not active`, 'ValidationError');
            }

            const rolse = ['admin', 'store_manager', 'warehouse_worker'];
            
            if (!rolse.includes(user.role)) 
            {
                throw new AppError(403, `User ${user_id} has no permission`, 'PermissionError');
            }

            const destinationLocation = await tx.location.findUnique(
                { where: { location_id } 
            });

            if (!destinationLocation)
            {
                throw new AppError(404, `Location ${location_id} not found`, 'NotFoundError');
            }

            if(destinationLocation.status !== 'working')
            {
                throw new AppError(409, `Location ${location_id} is not active`, 'ValidationError');
            }

            if(isSupplier)
            {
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
            }
            
            if(isSourceLocation)
            {
                const sourceLocation = await tx.location.findUnique({
                    where: { location_id: source_location_id }
                });

                if(!sourceLocation)
                {
                    throw new AppError(
                        404, 
                        `Source location ${source_location_id} not found`, 
                        'NotFoundError'
                    );        
                }

                if(sourceLocation.status !== 'working')
                {
                    throw new AppError(
                        409, 
                        `Source location ${source_location_id} not working`, 
                        'BusinessConflictError'
                    );
                }

                const sourceLocationStock = await tx.stock.findUnique({
                    where: { 
                        location_id_product_id: { location_id: source_location_id, product_id }
                    }
                });

                if(!sourceLocationStock || sourceLocationStock.quantity < quantity)
                {
                    throw new AppError(
                        409, 
                        `Source location ${source_location_id} has no enough stock`, 
                        'BusinessConflictError'
                    );
                }
            }
            const order = await tx.supply_order.create({
                data: {
                    supplier_id: isSupplier ? supplier_id : null,
                    source_location_id: isSourceLocation ? source_location_id : null,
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
            supply_order_id, source_location_id, status, location_id, user_id, limit, sort
        } = request.query;

        const limitNum = Math.min(100, Math.max(1, checkInt(limit) || 20));

        const where: Prisma.supply_orderWhereInput = {};

        if(checkInt(supply_order_id))
        {
            where.supply_order_id = Number(supply_order_id);
        }

        if(checkInt(location_id))
        {
            where.location_id = Number(location_id);
        }

        if(checkInt(user_id))
        {
            where.user_id = Number(user_id);
        }

        if(checkInt(source_location_id))
        {
            where.source_location_id = Number(source_location_id);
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
                    source_location: {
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


///---------------------------------------PATCH RECEIVE----------------------------------------------------
   


    fastify.patch<{ Params: SupplyOrderParams }>('/supply-order/:id/receive', async (request, reply) => {
        const supplyOrderId = checkInt(request.params.id);

        if(!supplyOrderId)
        {
            throw new AppError(400, 'invalid supply order id', 'ValidationError');
        }

        const deliveredOrder = await prisma.$transaction(async (tx) => {
            const updatedOrder = await tx.supply_order.updateMany({
                where: { supply_order_id: supplyOrderId, status: 'delivering' },
                data: { status: 'delivered' }
            });

            const order = await tx.supply_order.findUnique({
                where: { supply_order_id: supplyOrderId }
            });

            if (!order) 
            {
                throw new AppError(404, `Order ${supplyOrderId} not founded`, 'NotFoundError');
            }

            if (updatedOrder.count === 0)
            {
                throw new AppError(
                    409,
                    `Can't receive order with status ${order.status}"`,
                    'BusinessConflictError'
                );
            }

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
    
    

///---------------------------------------PATCH DISPATCH----------------------------------------------------
   

    fastify.patch<{ Params: SupplyOrderParams }>('/supply-order/:id/dispatch', async (request, reply) => {
        const supplyOrderId = checkInt(request.params.id);

        if(!supplyOrderId || supplyOrderId <= 0)
        {
            throw new AppError(400, 'invalid supply order id', 'ValidationError');
        }

        const dispatchedOrder = await prisma.$transaction(async (tx) => {
            const updatedOrder = await tx.supply_order.updateMany({
                where: { supply_order_id: supplyOrderId, status: 'pending' },
                data: { status: 'delivering' }
            });

            const order = await tx.supply_order.findUnique({
                where: { supply_order_id: supplyOrderId }
            });


            if (!order) 
            {
                throw new AppError(404, `Order ${supplyOrderId} not founded`, 'NotFoundError');
            }

            if (updatedOrder.count === 0) 
            {
                throw new AppError(
                    409,
                    `Can't dispatch order with status ${order.status}"`,
                    'BusinessConflictError'
                );
            }

            if(order.source_location_id !== null)
            {
                const updatedStock = await tx.stock.updateMany({
                    where: { 
                        location_id: order.source_location_id, 
                        product_id: order.product_id,
                        quantity: { gte: order.quantity } 
                    },
                    data: {
                        quantity: { decrement: order.quantity }
                    }
                })

                const stock = await tx.stock.findUnique({
                    where: { 
                        location_id_product_id: { location_id: order.source_location_id, product_id: order.product_id }}
                });

                if(!stock)
                {
                    throw new AppError(
                        404, 
                        `There is no stock of product ${order.product_id} on location ${order.location_id}`,
                        'NotFoundError'
                    );
                }

                if(updatedStock.count === 0)
                {
                    throw new AppError(
                        409, 
                        `Not enough stock of product ${order.product_id} on location ${order.location_id}`,
                        'BusinessConflictError'
                    )
                }
            }

            return order;
        });

        return reply.status(200).send({
            message: 'Supply order updated',
            dispatchedOrder
        });
    });



///---------------------------------------PATCH CANCEL----------------------------------------------------
   


    fastify.patch<{ Params: SupplyOrderParams }>('/supply-order/:id/cancel', async (request, reply) => {
        const supplyOrderId = checkInt(request.params.id);

        if(!supplyOrderId || supplyOrderId <= 0)
        {
            throw new AppError(400, 'invalid supply order id', 'ValidationError');
        }

        const canceledOrder = await prisma.$transaction(async (tx) => {
            const order = await tx.supply_order.findUnique({
                where: { supply_order_id: supplyOrderId }
            });

            if(!order)
            {
                throw new AppError(404, `Order ${supplyOrderId} not Found`, 'NotFoundError');
            }

            const statuses = ['delivering', 'pending'];
            if(!statuses.includes(order.status))
            {
                throw new AppError(
                    409, 
                    `Can't cancel order ${supplyOrderId} with status ${order.status}`,
                    'BusinessConflictError'
                );
            }

            const updatedOrder = await tx.supply_order.updateMany({
                where: {
                    supply_order_id: supplyOrderId,
                    status: order.status
                },
                data: {
                    status: 'cancelled'
                }
            });

            if(order.status === 'delivering' && order.source_location_id !== null)
            {
                await tx.stock.upsert({
                    where: {
                        location_id_product_id: { 
                            location_id: order.source_location_id, 
                            product_id: order.product_id 
                        }
                    },
                    update: {
                        quantity: { increment: order.quantity },
                    },
                    create: {
                        location_id: order.source_location_id,
                        product_id: order.product_id,
                        quantity: order.quantity,
                    },
                });
            }

            return { ...order, status: 'cancelled' };
        });

        return reply.status(200).send({
            message: 'Supply order updated',
            canceledOrder
        });
    });



    ///---------------------------------------DELETE----------------------------------------------------
   


    fastify.delete<{ Params: SupplyOrderParams }>('/supply-order/:id', async (request, reply) => {
        const supplyOrderId = checkInt(request.params.id);

        if(!supplyOrderId || supplyOrderId <= 0)
        {
            throw new AppError(400, 'invalid supply order id', 'ValidationError');
        }

        const deletedOrder = await prisma.$transaction(async (tx) => {
            const existingOrder = await tx.supply_order.findUnique({
                where: { supply_order_id: supplyOrderId }
            })

            if(!existingOrder)
            {
                throw new AppError(404, `Order ${supplyOrderId} not found`, 'NotFoundError');
            }

            const deleteResult = await tx.supply_order.deleteMany({
                where: { 
                    supply_order_id: supplyOrderId,
                    status: { in: ['pending', 'cancelled'] }
                },
            });

            if (deleteResult.count === 0)
            {
                throw new AppError(409, `Can't delete order with status: ${existingOrder.status}`, 'BusinessConflictError');
            }

            return existingOrder;
        });
        
        return reply.status(200).send({
            message: 'Supply Order deleted',
            deletedOrder
        });
    });

    
};


