import { FastifyInstance } from 'fastify';
import { prisma } from '../prisma.js';
import { Prisma } from '../../generated/prisma/client.js';

import { checkInt, validateInt, checkString, validateString } from '../parser.js';
import { AppError } from '../errors/error.js';

interface ProductQuery {
    category_id?: string;
    product_id?: string;
    search?: string;
    sort?: 'asc' | 'desc';
    limit?: string;
}

interface CreateProductBody {
    name: string;
    barcode: string;
    brand_id?: string | null;
    new_brand_name?: string | null;
    category_id?: string | null;
    new_category_name?: string | null;
    description: string;
    min_age: number;
    price: number;
    sku: string;
    supplier_ids?: number[];
};

export async function productRoutes(fastify: FastifyInstance) {
    

    ///----------------------------------------GET---------------------------------------------



    fastify.get<{Querystring: ProductQuery}>('/products', async (request, reply) => {
        const { product_id, category_id, search, sort, limit } = request.query;

        const limitNum = Math.min(100, Math.max(1, Number(limit) || 20));

        const where: Prisma.productWhereInput = {};

        if(checkInt(product_id)) {
            where.product_id = Number(product_id);
        }

        if(checkInt(category_id)) {
            where.category_id = Number(category_id);
        }

        if(search) {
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

        return { 
            data: products, 
            meta: { total, limit: limitNum } 
        };        
    });



    ///----------------------------------------POST---------------------------------------------



    fastify.post<{ Body: CreateProductBody }>('/products', async (request, reply) => {
        const {
            name, barcode, sku, description, new_brand_name, new_category_name, supplier_ids
        } = request.body;
        
        validateString(name, 'name');
        validateString(barcode, 'bracode');
        validateString(sku, 'sku');
        validateString(description, 'description');

        const category_id = checkInt(request.body.category_id);
        const brand_id = checkInt(request.body.brand_id);
        const min_age = validateInt(request.body.min_age, 'min_age');
        
        const hasNewCategoryName = 
            typeof new_category_name === 'string' && new_category_name.trim().length > 0;
        const hasNewBrandName = 
            typeof new_brand_name === 'string' && new_brand_name.trim().length > 0;

        if(category_id && hasNewCategoryName)
        {
            throw new AppError(409, `Can't operate both category_id and new name`, 'BusinessConflictError');
        }

        if(brand_id && hasNewBrandName)
        {
            throw new AppError(409, `Can't operate both brand_id abd new name`, 'BusinessConflictError');
        }

        if(supplier_ids != null && !Array.isArray(supplier_ids))
        {
            throw new AppError(400, 'Supplier ids must be an array', 'ValidationError');
        }
        const suppliers = supplier_ids ? [...new Set(supplier_ids)] : [];

        for(const supplier_id of suppliers) {
            if(!checkInt(supplier_id)) 
            {
                throw new AppError(
                    400, 
                    `Invalid supplier_ids it must be array with positive numbers`,
                    'ValidationError'
                );
            }
        }


        try {
            const createdProduct = await prisma.$transaction(async (tx) => {
                let finalCategoryId, finalBrandId;

                if(category_id)
                {
                    const category = await tx.category.findUnique({
                        where: { category_id }
                    });

                    if(!category)
                    {
                        throw new AppError(404, `Category ${category_id} not found`, 'NotFoundError');
                    }

                    finalCategoryId = category.category_id;

                } else if (hasNewCategoryName) {
                    const existingCategory = await tx.category.findFirst({
                        where: { name: { equals: new_category_name.trim(), mode: 'insensitive' } }
                    });

                    if(existingCategory)
                    {
                        throw new AppError(
                            409, 
                            `Category ${new_category_name} already exists, id: ${existingCategory.category_id}`, 
                            'BusinessConflictError'
                        );
                    }

                    const createdCategory = await tx.category.create({
                        data: { name: new_category_name.trim() }
                    });

                    finalCategoryId = createdCategory.category_id;
                }

                if(brand_id)
                {
                    const brand = await tx.brand.findUnique({
                        where: { brand_id }
                    });

                    if(!brand)
                    {
                        throw new AppError(404, `Brand ${brand_id} not found`, 'NotFoundError');
                    }

                    finalBrandId = brand.brand_id;

                } else if (hasNewBrandName) {
                    const existingBrand = await tx.brand.findFirst({
                        where: { name: { equals: new_brand_name.trim(), mode: 'insensitive' } }
                    });

                    if(existingBrand)
                    {
                        throw new AppError(
                            409, 
                            `Brand ${new_brand_name} already exists, id: ${existingBrand.brand_id}`, 
                            'BusinessConflictError'
                        );
                    }
                    const createdBrand = await tx.brand.create({
                        data: { name: new_brand_name.trim() }
                    });

                    finalBrandId = createdBrand.brand_id;
                }

                if(suppliers.length > 0)
                {
                    const suppliersCount = await tx.supplier.count({
                        where: { supplier_id: { in: suppliers } }
                    });

                    if(suppliersCount != suppliers.length)
                    {
                        throw new AppError(404, `Some suppliers not found`, 'NotFoundError');
                    }
                }

                const checkSkuBarcodeProduct = await tx.product.findFirst({
                    where: { OR: [ { sku: sku.trim() }, { barcode: barcode.trim() } ] }
                });

                if(checkSkuBarcodeProduct)
                {
                    throw new AppError(400, 'Your Sku/Barcode not unique and already exist', 'ValidationError');
                }

                const product = await tx.product.create({
                    data: {
                        category_id: finalCategoryId,
                        brand_id: finalBrandId,
                        name: name.trim(),
                        barcode,
                        sku,
                        description: description.trim(),
                        min_age
                    }
                });

                if(suppliers.length > 0)
                {
                    await tx.product_supplier.createMany({
                        data: suppliers.map((supplierId) => ({
                            product_id: product.product_id,
                            supplier_id: supplierId
                        }))
                    });
                }

                const resultProduct = await tx.product.findUnique({
                    where: { product_id: product.product_id },
                    include: {
                        category: true,
                        brand: true,
                        product_supplier: {
                            include: { supplier: true }
                        }
                    }
                });

                return resultProduct;
            });

            return reply.status(201).send(createdProduct);

        } catch (error) {
            if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
                const target = (error.meta?.target as string[])?.join(', ') || 'field';
                throw new AppError(
                    409,
                    `Unique constraint failed on: ${target}. Transaction rolled back.`,
                    'ValidationError'
                );
            }
            throw error;
        }
    });
}