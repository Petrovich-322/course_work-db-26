### Запит 1: Рейтинг постачальників за об'ємами постачань

Бізнес-питання: 
З якими постачальниками ми найбільше працюємо (об'єми) та скільки по часу

SQL-запит:

    with supplier_stats as (
        select 
            s.supplier_id,
            s.name as supplier_name,
            count(so.supply_order_id)::int as delivered_orders_count,
            count(distinct p.product_id)::int as unique_products_count,
            count(distinct b.brand_id)::int as unique_brands_count,
            sum(so.quantity)::int as total_units_supplied,
            round(avg(so.quantity), 2)::float as avg_units_per_order,
            min(so.date) as first_order_date,
            max(so.date) as last_order_date
        from supplier s
        join supply_order so on s.supplier_id = so.supplier_id
        join product p on so.product_id = p.product_id
        left join brand b on p.brand_id = b.brand_id
        where so.status = 'delivered'
        group by s.supplier_id, s.name
        having count(so.supply_order_id) >= ${minOrders} and sum(so.quantity) > 0
    )
    select 
        dense_rank() over (order by total_units_supplied desc)::int as rank,
        supplier_id,
        supplier_name,
        delivered_orders_count,
        unique_products_count,
        unique_brands_count,
        total_units_supplied,
        avg_units_per_order,
        round((total_units_supplied::numeric / 
            sum(total_units_supplied) over ()) * 100, 2
        )::float as share_percent,
        first_order_date,
        last_order_date
    from supplier_stats
    order by rank asc, delivered_orders_count desc;


Пояснення:
1) CTE
- Використано CTE, для попереднього обрахування, кількості товарів поставлених кожним постачальником
- join таблиць supply_order, supplier, product, для select, але supply_order потрібен також в логіці для where supply_order = 'delivered' оскільки нас для зручності (можливе скасування замовлення) цікавлять доставлені замовлення
- left join для brand, оскільки brand може бути null, то використано left join, щоб не втрачати записи через незданий бренд
- group by, фактично просто по саплаєр id, name було додано лише через вимоги select, оскільки фактично name уніклаьний(де-юре, не вкзаний як unique), групи створюються по постачальникам, оскільки шукаємо ми дані по постачальникам
- чисто для наглядності і виконаня вимог було додано having, спочатку minOrders щоб ми не розглядали наприклад постачальників у яких замовили щось лише раз і вони нам не потрібні в загальній статистиці, але потім зрозумів, що початково можна було створювати постачання з 0 quantity і поки я це тестував це так і було але потім я випадково скинув базу і це перевірка фактично не обов'язкова хоча і не зайва
- загалом в select просто, отрмуємо поля застосовуючи функції агрегацій до груп
2) Основний запит
- використовуємо dense_rank, з order by по отриманій з cte загальній кількоті поставленого товару
- selectимо інші поля, більгість яких перебираємо з того ж CTE, з цікавого під час підрахування відсоткового відношення цього постачальника в об'ємах до інших, треба було використати sum з over, оскільки інакше з агрегатною функцією це не працювало б, аналогічно замість over можна було б викорисати select з тим же sum, різниця майже нема
- в кінці ордер баєм по rank, якщо rank однаковий то по кількості товару їх впорядковуємо

Приклад виводу:
| rank | supplier_id | supplier_name | delivered_orders_count | unique_products_count | unique_brands_count | total_units_supplied | avg_units_per_order | share_percent | first_order_date | last_order_date |
|------|-------------|---------------|------------------------|-----------------------|---------------------|----------------------|---------------------|---------------|------------------|-----------------|
| 1 | 1 | ТОВ "ТехноОпт Україна" | 6 | 2 | 2 | 655 | 109.17 | 77.98 | 2026-11-10T10:30:00.000Z | 2026-12-14T20:46:00.083Z |
| 2 | 2 | ПрАТ "АгроТрейд Постач" | 2 | 2 | 2 | 185 | 92.5 | 22.02 | 2026-12-01T09:00:00.000Z | 2026-12-05T16:40:00.000Z |

**Метадані (`meta`):** `min_orders`: 1 | `total_suppliers`: 2