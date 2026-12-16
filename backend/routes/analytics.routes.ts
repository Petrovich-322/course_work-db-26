import { FastifyInstance } from 'fastify';
import { prisma } from '../prisma.js';
import { AppError } from '../errors/error.js';
import { validateInt } from '../parser.js';

interface SuppliersAnalyticsQuery {
    min_orders?: string;
}

interface SupplierPerformanceResponse {
    rank: number;
    supplier_id: number;
    supplier_name: string;
    delivered_orders_count: number;
    unique_products_count: number;
    unique_brands_count: number;
    total_units_supplied: number;
    avg_units_per_order: number;
    share_percent: number;
    first_order_date: Date;
    last_order_date: Date;
}

export async function analyticsRoutes(fastify: FastifyInstance) {
    fastify.get<{ Querystring: SuppliersAnalyticsQuery }>('/analytics/suppliers-performance', 
        async (request) => {
            const minOrders = request.query.min_orders ? 
                validateInt(request.query.min_orders, 'min_orders') : 1;

            const result = await prisma.$queryRaw<SupplierPerformanceResponse[]>
            `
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
            `;

            return {
                data: {
                    result
                },
                meta: {
                    min_orders: minOrders,
                    total_suppliers: result.length,
                }
            };
        }
    );
}
