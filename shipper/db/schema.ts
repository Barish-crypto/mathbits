import { sqliteTable, text, real } from 'drizzle-orm/sqlite-core';
export const points = sqliteTable('points', {id:text('id').primaryKey(),name:text('name').notNull(),address:text('address').notNull(),phone:text('phone').notNull().default(''),notes:text('notes').notNull().default(''),service:text('service').notNull(),updatedAt:text('updated_at').notNull(),latitude:real('latitude'),longitude:real('longitude')});
import {sql} from 'drizzle-orm';
import {integer,uniqueIndex,index} from 'drizzle-orm/sqlite-core';
export const shifts=sqliteTable('shifts',{id:text('id').primaryKey(),status:text('status').notNull().default('active'),started_at:text('started_at').notNull(),ended_at:text('ended_at'),start_km:real('start_km').notNull(),end_km:real('end_km'),income:integer('income'),fuel:integer('fuel'),orders:integer('orders'),area:text('area').notNull(),notes:text('notes').notNull().default('')},table=>[uniqueIndex('one_active_shift').on(table.status).where(sql`${table.status} = 'active'`)]);
export const waits=sqliteTable('waits',{id:text('id').primaryKey(),shift_id:text('shift_id').notNull().references(()=>shifts.id,{onDelete:'cascade'}),point_id:text('point_id').references(()=>points.id,{onDelete:'set null'}),point_name:text('point_name').notNull().default(''),minutes:integer('minutes').notNull(),area:text('area').notNull(),notes:text('notes').notNull().default(''),created_at:text('created_at').notNull()},table=>[index('waits_shift_id').on(table.shift_id)]);
export const sellerVisits=sqliteTable('seller_visits',{
 id:text('id').primaryKey(),sellerId:text('seller_id').notNull().references(()=>points.id,{onDelete:'cascade'}),
 timestamp:text('timestamp').notNull(),dayOfWeek:integer('day_of_week').notNull(),hour:integer('hour').notNull(),
 packageCount:integer('package_count').notNull(),waitingMinutes:real('waiting_minutes'),deliveryArea:text('delivery_area').notNull().default(''),
 distanceKm:real('distance_km'),earning:integer('earning'),durationMinutes:real('duration_minutes'),groupedOrderCount:integer('grouped_order_count').notNull().default(1),
 quality:text('quality').notNull().default('normal'),latitude:real('latitude'),longitude:real('longitude')
},table=>[index('seller_visits_seller_time').on(table.sellerId,table.timestamp),index('seller_visits_time').on(table.timestamp)]);
