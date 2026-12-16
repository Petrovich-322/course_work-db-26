import { prisma } from '../backend/prisma.js';

export async function resetDatabase() {
    await prisma.$executeRawUnsafe(`
        TRUNCATE TABLE 
            supply_order,
            stock,
            product_supplier,
            product,
            users,
            location,
            supplier,
            brand,
            category,
            city
        RESTART IDENTITY CASCADE;
    `);
}