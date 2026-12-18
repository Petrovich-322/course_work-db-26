import { FastifyInstance } from 'fastify';
import { prisma } from '../prisma.js';
import { Prisma, user_role, user_state } from '../../generated/prisma/client.js';
import { checkInt, validateInt, validateString } from '../parser.js';
import { AppError } from '../errors/error.js';
import * as argon2 from 'argon2';

interface usersQuery {
    state?: user_state;
    userId?: string;
    search?: string;
    role?: user_role;
    location_id?: string;
    sort?: 'asc' | 'desc';
    limit?: string;
    with_dismissed?: string;
}

interface usersParams {
    userId: string;
}

interface UsersBody {
    email?: string;
    name: string;
    phone?: string;
    password: string;
    role: user_role;
    state: user_state;
    location_id: number;
}

export async function usersRoutes(fastify: FastifyInstance) {


    ///----------------------------------------GET---------------------------------------------



    fastify.get<{ Querystring: usersQuery }>('/users', async (request, reply) => {
        const { state, userId, role, location_id, with_dismissed, search, sort, limit } = request.query;

        const limitNum = Math.min(100, Math.max(1, checkInt(limit) || 20));

        const where: Prisma.usersWhereInput = {};

        if(state) {
            where.state = state;
        } else if (with_dismissed !== 'true') {
            where.state = { not: 'dismissed' };
        }

        if(role)
        {
            where.role = role;
        }

        if(search)
        {
            where.OR = [
                { name: { contains: search, mode: 'insensitive' } },
            ];
        }

        if(checkInt(location_id))
        {
            where.location_id = Number(location_id);
        }

        if(checkInt(userId))
        {
            where.user_id = Number(userId);
        }

        const [users, total] = await Promise.all([
            prisma.users.findMany({
                where,
                    select: {
                        user_id: true,
                        name: true,
                        state: true,
                        phone: true,
                        email: true,
                        role: true,
                        location: {
                            include: {
                                city: true
                            }
                        }
                },
                orderBy: {
                    name: sort === 'desc' ? 'desc' : 'asc',
                },
                take: limitNum,
            }),
            prisma.users.count({ where })
        ]);

        return { 
            data: users, 
            meta: { total, limit: limitNum } 
        };

    });



    ///----------------------------------------POST---------------------------------------------



    fastify.post<{Body: UsersBody}>('/users', async (request, reply) => {
        const { name, email, phone, password, role, state } = request.body;
        
        validateString(name, 'name');
        validateString(password, 'password');
        validateString(role, 'role');
        validateString(state, 'state');
        
        const location_id = validateInt(request.body.location_id, 'location_id');
        
        if(!phone && !email)
        {
            throw new AppError(400, 'phone or email must be present', 'ValidationError');
        }

        const roles: user_role[] = ['admin', 'cashier', 'store_manager', 'warehouse_worker'];
        const states: user_state[] = ['dismissed', 'not_working', 'working'];

        if(!roles.includes(role))
        {
            throw new AppError(400, `role ${role} not used`, 'ValidationError');
        }
        if(!states.includes(state))
        {
            throw new AppError(400, `state ${state} not used`, 'ValidationError');
        }

        const pass_hash = await argon2.hash(password);

        const createdUser = await prisma.$transaction(async (tx) => {
            const existingLocation = await tx.location.findUnique({
                where: { location_id }
            });
            
            if(!existingLocation){
                throw new AppError(404, `Location ${location_id} not found`, 'NotFoundError');
            }

            const user = await tx.users.create({
                data: {
                    location_id, name, state, role, pass_hash, email, phone
                }, 
                select: { 
                    user_id: true,
                    location_id: true, 
                    name: true, 
                    state: true, 
                    role: true, 
                    email: true, 
                    phone: true 
                }
            });

            return user;
        });
        return reply.status(201).send(createdUser);
    });


    ///----------------------------------------SOFT DELETE---------------------------------------------


    
    fastify.delete<{ Params: usersParams }>('/users/:userId', async (request, reply) => {
        const userId = validateInt(request.params.userId, 'userId');

        const deletedUser = await prisma.$transaction(async (tx) =>{
            const existingUser = await prisma.users.findUnique({
                where: { user_id: userId },
                select: {
                    user_id: true,
                    role: true,
                    state: true,
                    location_id: true,
                    name: true
                }
            });

            if(!existingUser)
            {
                throw new AppError(404, `User ${userId} not found`, 'NotFoundError');
            }

            if(existingUser.state === 'dismissed')
            {
                throw new AppError(409, `User ${userId} is already dismissed`, 'BusinessConflictError');
            }

            const deliveringOrders = await tx.supply_order.count({
                where: {
                    user_id: userId,
                    status: 'delivering'
                }
            });

            if(deliveringOrders > 0)
            {
                throw new AppError(
                    409, 
                    `Can't delete user ${userId} he manages delivering order(s)`, 
                    'BusinessConflictError'
                );
            }


            const deletedOrders = await tx.supply_order.deleteMany({
                where: {
                    user_id: userId,
                    status: 'pending'
                }
            });

            const updatedUser = await tx.users.updateMany({
                where: {
                    user_id: userId,
                    state: { not: 'dismissed' }
                },
                data: {
                    state: 'dismissed',
                    location_id: null
                }
            });

            if(updatedUser.count === 0)
            {
                throw new AppError(409, `User ${userId} state was changed concurrently`, 'BusinessConflictError');
            }


            return {
                user: {
                    ...existingUser,
                    state: 'dismissed',
                    location_id: null
                },
                countOfDeletedOrders: deletedOrders.count
            }

        });

        return { 
            data: deletedUser
        };

    });
    
};
