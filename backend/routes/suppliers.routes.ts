import { FastifyInstance } from 'fastify';
import { prisma } from '../prisma.js';
import { Prisma } from '../../generated/prisma/client.js';

import { checkInt, validateInt, checkString, validateString } from '../parser.js';
import { AppError } from '../errors/error.js';

interface SupplierQuery {
    supplier_id?: string;
    search?: string;
    limit?: string;
}

interface SupplierBody {
    description?: string;
    email?: string;
    name: string;
    phone?: string;
}

export async function suppliersRoutes(fastify: FastifyInstance) {
    

    ///----------------------------------------GET---------------------------------------------



    fastify.get<{Querystring: SupplierQuery}>('/suppliers', async (request, reply) => {
        const { supplier_id, search, limit } = request.query;

        const limitNum = Math.min(100, Math.max(1, Number(limit) || 20));

        const where: Prisma.supplierWhereInput = {};

        if(checkInt(supplier_id)) {
            where.supplier_id = Number(supplier_id);
        }

        if(search) {
            where.OR = [
                { name: { contains: search, mode: 'insensitive' } },
                { description: { contains: search, mode: 'insensitive' } },
                { email: { contains: search, mode: 'insensitive' } }
            ];
        }

        const [suppliers, total] = await Promise.all([
            prisma.supplier.findMany({
                where,
                take: limitNum,
            }),
            prisma.supplier.count({ where })
        ]);

        return { 
            data: suppliers, 
            meta: { total, limit: limitNum } 
        };        
    });



    ///----------------------------------------POST---------------------------------------------



    fastify.post<{Body: SupplierBody}>('/suppliers', async (request, reply) => {
        const name = validateString(request.body.name, 'name');
        const phone = checkString(request.body.phone);
        const email = checkString(request.body.email);
        const description = checkString(request.body.description);

        if(!phone && !email)
        {
            throw new AppError(400, 'phone or email must be present', 'ValidationError');
        }

        const supplier = await prisma.supplier.create({
            data: { name, phone, email, description }
        });

        return reply.status(201).send(supplier);
    });
}
