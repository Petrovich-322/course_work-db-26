import 'dotenv/config';
import { prisma } from '../backend/prisma.js';

async function main() {
  await prisma.supply_order.deleteMany();
  await prisma.stock.deleteMany();
  await prisma.product_supplier.deleteMany();
  await prisma.product.deleteMany();
  await prisma.users.deleteMany();
  await prisma.location.deleteMany();
  await prisma.supplier.deleteMany();
  await prisma.brand.deleteMany();
  await prisma.category.deleteMany();
  await prisma.city.deleteMany();

  const kyiv = await prisma.city.create({ data: { name: 'Київ' } });
  const lviv = await prisma.city.create({ data: { name: 'Львів' } });
  const kremenchuk = await prisma.city.create({ data: { name: 'Кременчук' } });

  const catElectronics = await prisma.category.create({ data: { name: 'Електроніка' } });
  const catDrinks = await prisma.category.create({ data: { name: 'Напої' } });
  const catGrocery = await prisma.category.create({ data: { name: 'Бакалія' } });

  const brandSony = await prisma.brand.create({ data: { name: 'Sony' } });
  const brandLogitech = await prisma.brand.create({ data: { name: 'Logitech' } });
  const brandMorshynska = await prisma.brand.create({ data: { name: 'Моршинська' } });
  const brandChumak = await prisma.brand.create({ data: { name: 'Чумак' } });

  const locWarehouseKyiv = await prisma.location.create({
    data: {
      name: 'Центральний склад Київ-1',
      type: 'warehouse',
      status: 'working',
      city_id: kyiv.city_id,
      street_address: 'вул. Промислова, 14',
    },
  });

  const locStoreLviv = await prisma.location.create({
    data: {
      name: 'Магазин Львів-Центр',
      type: 'store',
      status: 'working',
      city_id: lviv.city_id,
      street_address: 'пр. Свободи, 22',
    },
  });

  const locStoreClosed = await prisma.location.create({
    data: {
      name: 'Магазин Кременчук-Резерв',
      type: 'store',
      status: 'closed',
      city_id: kremenchuk.city_id,
      street_address: 'вул. Соборна, 8',
    },
  });

  const admin = await prisma.users.create({
    data: {
      location_id: locWarehouseKyiv.location_id,
      name: 'Олександр Ковальчук',
      pass_hash: '$2b$10$examplehashadmin1234567890',
      email: 'admin@supply.ua',
      phone: '+380671112233',
      role: 'admin',
      state: 'working',
    },
  });

  const manager = await prisma.users.create({
    data: {
      location_id: locStoreLviv.location_id,
      name: 'Ірина Мельник',
      pass_hash: '$2b$10$examplehashmanager1234567890',
      email: 'irina@supply.ua',
      phone: '+380504445566',
      role: 'store_manager',
      state: 'working',
    },
  });

  await prisma.users.create({
    data: {
      location_id: locWarehouseKyiv.location_id,
      name: 'Тарас Бондар',
      pass_hash: '$2b$10$examplehashworker1234567890',
      email: 'taras@supply.ua',
      phone: '+380937778899',
      role: 'warehouse_worker',
      state: 'dismissed',
    },
  });

  const supTech = await prisma.supplier.create({
    data: {
      name: 'ТОВ "ТехноОпт Україна"',
      phone: '+380441234567',
      email: 'sales@technoopt.ua',
      description: 'Офіційний дистрибʼютор електроніки та периферії',
    },
  });

  const supFood = await prisma.supplier.create({
    data: {
      name: 'ПрАТ "АгроТрейд Постач"',
      phone: '+380322987654',
      email: 'orders@agrotrade.ua',
      description: 'Постачальник продуктів харчування та напоїв',
    },
  });

  const prodMouse = await prisma.product.create({
    data: {
      category_id: catElectronics.category_id,
      brand_id: brandLogitech.brand_id,
      name: 'Миша бездротова Logitech G305',
      sku: 'LOG-G305-BLK',
      barcode: '4820001000011',
      min_age: 0,
      price: 1899.0,
      description: 'Ігрова бездротова миша з сенсором HERO',
    },
  });

  const prodHeadphones = await prisma.product.create({
    data: {
      category_id: catElectronics.category_id,
      brand_id: brandSony.brand_id,
      name: 'Навушники Sony WH-CH520',
      sku: 'SNY-CH520-BLU',
      barcode: '4820001000028',
      min_age: 0,
      price: 2499.5,
      description: 'Bluetooth-навушники з автономністю до 50 годин',
    },
  });

  const prodWater = await prisma.product.create({
    data: {
      category_id: catDrinks.category_id,
      brand_id: brandMorshynska.brand_id,
      name: 'Вода мінеральна Моршинська 1.5л',
      sku: 'MRS-1500-STILL',
      barcode: '4820002000010',
      min_age: 0,
      price: 24.5,
      description: 'Природна негазована вода',
    },
  });

  const prodKetchup = await prisma.product.create({
    data: {
      category_id: catGrocery.category_id,
      brand_id: brandChumak.brand_id,
      name: 'Кетчуп Чумак Лагідний 250г',
      sku: 'CHM-KTC-250',
      barcode: '4820003000019',
      min_age: 0,
      price: 38.0,
      description: 'Томатний кетчуп без консервантів',
    },
  });

  await prisma.product_supplier.createMany({
    data: [
      { supplier_id: supTech.supplier_id, product_id: prodMouse.product_id },
      { supplier_id: supTech.supplier_id, product_id: prodHeadphones.product_id },
      { supplier_id: supFood.supplier_id, product_id: prodWater.product_id },
      { supplier_id: supFood.supplier_id, product_id: prodKetchup.product_id },
    ],
  });

  await prisma.stock.createMany({
    data: [
      { location_id: locWarehouseKyiv.location_id, product_id: prodMouse.product_id, quantity: 45 },
      { location_id: locWarehouseKyiv.location_id, product_id: prodHeadphones.product_id, quantity: 20 },
      { location_id: locWarehouseKyiv.location_id, product_id: prodWater.product_id, quantity: 500 },
      { location_id: locStoreLviv.location_id, product_id: prodMouse.product_id, quantity: 10 },
      { location_id: locStoreLviv.location_id, product_id: prodWater.product_id, quantity: 120 },
      { location_id: locStoreLviv.location_id, product_id: prodKetchup.product_id, quantity: 65 },
    ],
  });

  await prisma.supply_order.createMany({
    data: [
      {
        supplier_id: supTech.supplier_id,
        location_id: locWarehouseKyiv.location_id,
        user_id: admin.user_id,
        product_id: prodMouse.product_id,
        quantity: 55,
        date: new Date('2026-11-10T10:30:00Z'),
      },
      {
        supplier_id: supTech.supplier_id,
        location_id: locWarehouseKyiv.location_id,
        user_id: admin.user_id,
        product_id: prodHeadphones.product_id,
        quantity: 20,
        date: new Date('2026-11-12T14:15:00Z'),
      },
      {
        supplier_id: supFood.supplier_id,
        location_id: locStoreLviv.location_id,
        user_id: manager.user_id,
        product_id: prodWater.product_id,
        quantity: 120,
        date: new Date('2026-12-01T09:00:00Z'),
      },
      {
        supplier_id: supFood.supplier_id,
        location_id: locStoreLviv.location_id,
        user_id: manager.user_id,
        product_id: prodKetchup.product_id,
        quantity: 65,
        date: new Date('2026-12-05T16:40:00Z'),
      },
    ],
  });

  console.log('Seed completed successfully');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });