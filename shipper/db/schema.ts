import { sqliteTable, text } from 'drizzle-orm/sqlite-core';
export const points = sqliteTable('points', {id:text('id').primaryKey(),name:text('name').notNull(),address:text('address').notNull(),phone:text('phone').notNull().default(''),notes:text('notes').notNull().default(''),service:text('service').notNull(),updatedAt:text('updated_at').notNull()});
