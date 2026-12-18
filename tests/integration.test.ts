import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import * as argon2 from 'argon2';
import Fastify from 'fastify';
import { buildApp } from '../backend/app.js';
import { locationRoutes } from '../backend/routes/location.routes.js';
import { prisma } from '../backend/prisma.js';
import { suppliersRoutes } from '../backend/routes/suppliers.routes.js';
import { resetDatabase } from './reset.db.js';

const app = buildApp();
const addedRoutesApp = Fastify({ logger: false });
addedRoutesApp.register(locationRoutes);
addedRoutesApp.register(suppliersRoutes);

async function makeFixture() {
    const city = await prisma.city.create({ data: { name: 'Тестове місто' } });
    const warehouse = await prisma.location.create({
        data: { name: 'Склад тестовий', type: 'warehouse', status: 'working', city_id: city.city_id, street_address: 'вул. Тестова, 1' },
    });
    const store = await prisma.location.create({
        data: { name: 'Магазин тестовий', type: 'store', status: 'working', city_id: city.city_id, street_address: 'вул. Тестова, 2' },
    });
    const user = await prisma.users.create({
        data: { name: 'Тестовий адміністратор', pass_hash: 'test-hash', role: 'admin', state: 'working', location_id: warehouse.location_id },
    });
    const cashier = await prisma.users.create({
        data: { name: 'Тестовий касир', pass_hash: 'test-hash', role: 'cashier', state: 'working', location_id: store.location_id },
    });
    const supplier = await prisma.supplier.create({ data: { name: 'Постачальник тестовий' } });
    const brand = await prisma.brand.create({ data: { name: 'Бренд тестовий' } });
    const category = await prisma.category.create({ data: { name: 'Категорія тестова' } });
    const product = await prisma.product.create({
        data: {
            name: 'Тестовий товар', sku: 'TEST-SKU-1', barcode: 'TEST-BARCODE-1',
            description: 'Опис товару', min_age: 0, price: 12.5,
            brand_id: brand.brand_id, category_id: category.category_id,
        },
    });
    await prisma.product_supplier.create({ data: { product_id: product.product_id, supplier_id: supplier.supplier_id } });
    return { city, warehouse, store, user, cashier, supplier, brand, category, product };
}

describe('інтеграційні тести API та PostgreSQL', () => {
    beforeAll(async () => {
        await app.ready();
        await addedRoutesApp.ready();
    });
    beforeEach(async () => { await resetDatabase(); });
    afterEach(async () => { await resetDatabase(); });
    afterAll(async () => {
        await app.close();
        await addedRoutesApp.close();
        await prisma.$disconnect();
    });

    it('створює товар разом із новими категорією, брендом і зв’язком постачальника', async () => {
        const { supplier } = await makeFixture();
        const response = await app.inject({
            method: 'POST', url: '/products',
            payload: {
                name: 'Новий товар', sku: 'NEW-SKU', barcode: 'NEW-BARCODE', description: 'Новий опис',
                min_age: 5, price: 25.75, new_brand_name: 'Новий бренд',
                new_category_name: 'Нова категорія', supplier_ids: [supplier.supplier_id],
            },
        });
        expect(response.statusCode).toBe(201);
        const created = response.json();
        expect(created.name).toBe('Новий товар');
        expect(created.brand.name).toBe('Новий бренд');
        expect(created.category.name).toBe('Нова категорія');
        expect(created.product_supplier).toHaveLength(1);
        expect(await prisma.product.count()).toBe(2);
    });

    it('фільтрує, сортує та читає товари з бази даних', async () => {
        const { product } = await makeFixture();
        await prisma.product.create({ data: { name: 'Інший товар', sku: 'TEST-SKU-2', barcode: 'TEST-BARCODE-2', description: 'Інший опис', price: 99 } });
        const response = await app.inject({ method: 'GET', url: `/products?search=тестовий&sort=desc` });
        expect(response.statusCode).toBe(200);
        expect(response.json().meta.total).toBe(1);
        expect(response.json().data[0].product_id).toBe(product.product_id);
        expect(response.json().data[0].brand.name).toBe('Бренд тестовий');
    });

    it('продає кількість товару, об’єднуючи повторені позиції та списуючи залишок', async () => {
        const { store, cashier, product } = await makeFixture();
        await prisma.stock.create({ data: { location_id: store.location_id, product_id: product.product_id, quantity: 10 } });
        const response = await app.inject({
            method: 'POST', url: '/stock/sell',
            payload: { location_id: store.location_id, user_id: cashier.user_id, productsList: [
                { product_id: product.product_id, quantity: 2 }, { product_id: product.product_id, quantity: 3 },
            ] },
        });
        expect(response.statusCode).toBe(200);
        expect(response.json().items[0].sold_quantity).toBe(5);
        expect(response.json().items[0].remaining_quantity).toBe(5);
        expect((await prisma.stock.findUnique({ where: { location_id_product_id: { location_id: store.location_id, product_id: product.product_id } } }))?.quantity).toBe(5);
    });

    it('читає залишки та фільтрує їх за магазином і товаром', async () => {
        const { store, warehouse, product } = await makeFixture();
        const second = await prisma.product.create({ data: {
            name: 'Другий товар', sku: 'SECOND', barcode: 'SECOND-B', description: 'Опис',
        } });
        await prisma.stock.createMany({ data: [
            { location_id: store.location_id, product_id: product.product_id, quantity: 8 },
            { location_id: warehouse.location_id, product_id: product.product_id, quantity: 15 },
            { location_id: store.location_id, product_id: second.product_id, quantity: 3 },
        ] });

        const response = await app.inject({
            method: 'GET', url: `/stock?location_id=${store.location_id}&product_id=${product.product_id}`,
        });
        expect(response.statusCode).toBe(200);
        expect(response.json().meta.total).toBe(1);
        expect(response.json().data[0]).toMatchObject({
            location_id: store.location_id, product_id: product.product_id, quantity: 8,
        });
    });

    it('відкочує всі списання, якщо одна позиція продажу має недостатній запас', async () => {
        const { store, cashier, product } = await makeFixture();
        const second = await prisma.product.create({ data: { name: 'Другий товар', sku: 'SECOND', barcode: 'SECOND-B', description: 'Опис' } });
        await prisma.stock.createMany({ data: [
            { location_id: store.location_id, product_id: product.product_id, quantity: 8 },
            { location_id: store.location_id, product_id: second.product_id, quantity: 1 },
        ] });
        const response = await app.inject({
            method: 'POST', url: '/stock/sell',
            payload: { location_id: store.location_id, user_id: cashier.user_id, productsList: [
                { product_id: product.product_id, quantity: 3 }, { product_id: second.product_id, quantity: 2 },
            ] },
        });
        expect(response.statusCode).toBe(409);
        expect((await prisma.stock.findUnique({ where: { location_id_product_id: { location_id: store.location_id, product_id: product.product_id } } }))?.quantity).toBe(8);
    });

    it('створює, читає, проводить та отримує постачання з оновленням залишку', async () => {
        const { warehouse, user, supplier, product } = await makeFixture();
        const body = { supplier_id: supplier.supplier_id, source_location_id: null, location_id: warehouse.location_id, user_id: user.user_id, product_id: product.product_id, quantity: 7 };
        const created = await app.inject({ method: 'POST', url: '/supply-order', payload: body });
        expect(created.statusCode).toBe(201);
        const id = created.json().supply_order_id;
        expect((await app.inject({ method: 'GET', url: `/supply-order?supply_order_id=${id}` })).json().meta.total).toBe(1);
        expect((await app.inject({ method: 'PATCH', url: `/supply-order/${id}/dispatch` })).statusCode).toBe(200);
        expect((await app.inject({ method: 'PATCH', url: `/supply-order/${id}/receive` })).statusCode).toBe(200);
        expect((await prisma.supply_order.findUnique({ where: { supply_order_id: id } }))?.status).toBe('delivered');
        expect((await prisma.stock.findUnique({ where: { location_id_product_id: { location_id: warehouse.location_id, product_id: product.product_id } } }))?.quantity).toBe(7);
    });

    it('відкочує статус замовлення, якщо відвантаження зі складу не має достатнього запасу', async () => {
        const { warehouse, store, user, product } = await makeFixture();
        await prisma.stock.create({ data: { location_id: warehouse.location_id, product_id: product.product_id, quantity: 1 } });
        const order = await prisma.supply_order.create({ data: {
            source_location_id: warehouse.location_id, location_id: store.location_id,
            user_id: user.user_id, product_id: product.product_id, quantity: 4,
        } });
        const response = await app.inject({ method: 'PATCH', url: `/supply-order/${order.supply_order_id}/dispatch` });
        expect(response.statusCode).toBe(409);
        expect((await prisma.supply_order.findUnique({ where: { supply_order_id: order.supply_order_id } }))?.status).toBe('pending');
    });

    it('скасовує й видаляє замовлення, дозволені за статусом', async () => {
        const { warehouse, user, supplier, product } = await makeFixture();
        const created = await app.inject({ method: 'POST', url: '/supply-order', payload: {
            supplier_id: supplier.supplier_id, source_location_id: null, location_id: warehouse.location_id,
            user_id: user.user_id, product_id: product.product_id, quantity: 2,
        } });
        const id = created.json().supply_order_id;
        expect((await app.inject({ method: 'PATCH', url: `/supply-order/${id}/cancel` })).statusCode).toBe(200);
        expect((await app.inject({ method: 'DELETE', url: `/supply-order/${id}` })).statusCode).toBe(200);
        expect(await prisma.supply_order.count()).toBe(0);
    });

    it('повертає користувачів, а видалення виконує як м’яке звільнення', async () => {
        const { user } = await makeFixture();
        const list = await app.inject({ method: 'GET', url: '/users' });
        expect(list.statusCode).toBe(200);
        expect(list.json().meta.total).toBe(2);
        const removed = await app.inject({ method: 'DELETE', url: `/users/${user.user_id}` });
        expect(removed.statusCode).toBe(200);
        const updated = await prisma.users.findUnique({ where: { user_id: user.user_id } });
        expect(updated?.state).toBe('dismissed');
        expect(updated?.location_id).toBeNull();
    });

    it('створює користувача, зберігає хеш пароля і не повертає його клієнту', async () => {
        const { store } = await makeFixture();
        const password = 'Secret-pass-123';
        const response = await app.inject({
            method: 'POST', url: '/users',
            payload: {
                name: 'Новий користувач', email: 'new.user@example.test',
                password, role: 'cashier', state: 'working', location_id: store.location_id,
            },
        });

        expect(response.statusCode).toBe(201);
        const responseUser = response.json();
        expect(responseUser).toMatchObject({
            name: 'Новий користувач', email: 'new.user@example.test',
            role: 'cashier', state: 'working', location_id: store.location_id,
        });
        expect(responseUser).not.toHaveProperty('password');
        expect(responseUser).not.toHaveProperty('pass_hash');

        const storedUser = await prisma.users.findUnique({ where: { user_id: responseUser.user_id } });
        expect(storedUser).not.toBeNull();
        expect(storedUser?.pass_hash).not.toBe(password);
        expect(await argon2.verify(storedUser!.pass_hash, password)).toBe(true);
    });

    it('створює локацію в новому місті та зберігає зв’язок із містом', async () => {
        const response = await addedRoutesApp.inject({
            method: 'POST', url: '/locations',
            payload: {
                new_cty_name: 'Нове тестове місто', name: 'Новий тестовий магазин',
                type: 'store', status: 'working', street_address: 'вул. Тестова, 10',
            },
        });

        expect(response.statusCode).toBe(201);
        expect(response.json()).toMatchObject({
            name: 'Новий тестовий магазин', type: 'store', status: 'working',
            street_address: 'вул. Тестова, 10', city: { name: 'Нове тестове місто' },
        });
        expect(await prisma.city.count()).toBe(1);
        expect(await prisma.location.count()).toBe(1);
    });

    it('створює постачальника та зберігає очищені контактні дані', async () => {
        const response = await addedRoutesApp.inject({
            method: 'POST', url: '/suppliers',
            payload: {
                name: '  Новий постачальник  ', phone: '  +380501234567  ',
                email: '  supplier@example.test  ', description: '  Тестовий опис  ',
            },
        });

        expect(response.statusCode).toBe(201);
        expect(response.json()).toMatchObject({
            name: 'Новий постачальник', phone: '+380501234567',
            email: 'supplier@example.test', description: 'Тестовий опис',
        });
        expect(await prisma.supplier.count()).toBe(1);
        expect(await prisma.supplier.findFirst({ where: { email: 'supplier@example.test' } })).not.toBeNull();
    });

    it('повертає правильні агрегати аналітики за доставленими замовленнями', async () => {
        const { warehouse, user, supplier, product } = await makeFixture();
        await prisma.supply_order.createMany({ data: [
            { supplier_id: supplier.supplier_id, location_id: warehouse.location_id, user_id: user.user_id, product_id: product.product_id, quantity: 4, status: 'delivered' },
            { supplier_id: supplier.supplier_id, location_id: warehouse.location_id, user_id: user.user_id, product_id: product.product_id, quantity: 6, status: 'delivered' },
            { supplier_id: supplier.supplier_id, location_id: warehouse.location_id, user_id: user.user_id, product_id: product.product_id, quantity: 100, status: 'cancelled' },
        ] });
        const response = await app.inject({ method: 'GET', url: '/analytics/suppliers-performance?min_orders=2' });
        expect(response.statusCode).toBe(200);
        const { result } = response.json().data;
        expect(response.json().meta).toMatchObject({ min_orders: 2, total_suppliers: 1 });
        expect(result[0]).toMatchObject({
            supplier_id: supplier.supplier_id, delivered_orders_count: 2,
            unique_products_count: 1, unique_brands_count: 1,
            total_units_supplied: 10, avg_units_per_order: 5, share_percent: 100,
        });
    });

    it('повертає помилку валідації та не створює замовлення з нульовою кількістю', async () => {
        const { warehouse, user, supplier, product } = await makeFixture();
        const response = await app.inject({ method: 'POST', url: '/supply-order', payload: {
            supplier_id: supplier.supplier_id, source_location_id: null, location_id: warehouse.location_id,
            user_id: user.user_id, product_id: product.product_id, quantity: 0,
        } });
        expect(response.statusCode).toBe(400);
        expect(await prisma.supply_order.count()).toBe(0);
    });
});
