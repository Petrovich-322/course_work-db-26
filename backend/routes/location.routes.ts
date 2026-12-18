import { FastifyInstance } from 'fastify';
import { prisma } from '../prisma.js';
import { location_status, location_type, Prisma } from '../../generated/prisma/client.js';

import { checkInt, validateString, validateInt, checkString} from '../parser.js';
import { AppError } from '../errors/error.js';

interface LocationQuery {
    location_id?: string;
    search?: string;
    type?: location_type;
    city_id?: string;
    status?: location_status;
    limit?: string;
}

interface LocationBody {
    city_id: number;
    new_cty_name: string;
    type: location_type;
    status: location_status;
    street_address: string;
    name: string;
}


export async function locationRoutes(fastify: FastifyInstance) {
    

    ///----------------------------------------GET---------------------------------------------



    fastify.get<{Querystring: LocationQuery}>('/locations', async (request, reply) => {
        const { location_id, city_id, status, type, search, limit } = request.query;

        const limitNum = Math.min(100, Math.max(1, Number(limit) || 20));

        const where: Prisma.locationWhereInput = {};

        if(checkInt(location_id)) {
            where.location_id = Number(location_id);
        }

        if(checkInt(city_id)) 
        {
            where.city_id = Number(city_id);
        }

        const statuses: location_status[] = ['closed', 'destroyed', 'working']; 
        if(status && !statuses.includes(status))
        {
            throw new AppError(404, `Status ${status} not used`, 'NotFoundError');
        }

        const types: location_type[] = ['store', 'warehouse'];
        if(type && !types.includes(type))
        {
            throw new AppError(404, `Type ${type} not used`, 'NotFoundError');
        }

        if(search) {
            where.OR = [
                { name: { contains: search, mode: 'insensitive' } }
            ];
        }

        const [locations, total] = await Promise.all([
            prisma.location.findMany({
                where,
                include: {
                    city: true
                },
                take: limitNum,
            }),
            prisma.location.count({ where })
        ]);

        return { 
            data: locations, 
            meta: { total, limit: limitNum } 
        };        
    });


    
    
    
    ///----------------------------------------POST---------------------------------------------



    fastify.post<{Body: LocationBody}>('/locations', async (request, reply) => {
        const city_id = checkInt(request.body.city_id);
        const new_city_name = checkString(request.body.new_cty_name);
        const name = validateString(request.body.name, 'name');
        const street_address = validateString(request.body.street_address, 'address');
        const { status, type } = request.body;
        checkString(status); checkString(type);

        const statuses: location_status[] = ['closed', 'destroyed', 'working']; 
        const types: location_type[] = ['store', 'warehouse'];

        if(!statuses.includes(status))
        {
            throw new AppError(404, `Status ${status} not used`, 'BusinessConflictError');
        }

        if(!types.includes(type))
        {
            throw new AppError(404, `Type ${type} not used`, 'BusinessConflictError');
        }

        if(!city_id && !new_city_name)
        {
            throw new AppError(
                400, 
                'City_id or New_city_name must be present', 
                'BusinessConflictError'
            );
        }

        if(city_id && new_city_name)
        {
            throw new AppError(
                400, 
                'Only city_id or New_city_name must be present', 
                'BusinessConflictError'
            );
        }


        const location = await prisma.$transaction(async (tx) => {
            let finalCityId;
            
            if(city_id)
            {
                const existing_city = await tx.city.findUnique({
                    where: { city_id }
                });

                if(!existing_city)
                {
                    throw new AppError(404, `City ${city_id} not found`, 'NotFoundError');
                }

                finalCityId = city_id;
            }

            if(new_city_name)
            {
                const existing_city = await tx.city.findFirst({
                    where: { name: new_city_name }
                })

                if(existing_city)
                {
                    throw new AppError(400, `City ${new_city_name} already exist`, 'ValidationError');
                }

                const city = await tx.city.create({
                    data: { name: new_city_name }
                });

                finalCityId = city.city_id;
            }

            if(!finalCityId){
                throw new AppError(400, `Invalied city data`, 'ValidationError');
            }

            const createdLocation = await tx.location.create({
                data: {
                    name, city_id: finalCityId, type, status, street_address
                },
                include: { city: true }
            })

            return createdLocation; 
        });

        return reply.status(201).send(location);
    });
}
