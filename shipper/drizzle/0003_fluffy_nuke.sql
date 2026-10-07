CREATE TABLE `seller_visits` (
	`id` text PRIMARY KEY NOT NULL,
	`seller_id` text NOT NULL,
	`timestamp` text NOT NULL,
	`day_of_week` integer NOT NULL,
	`hour` integer NOT NULL,
	`package_count` integer NOT NULL,
	`waiting_minutes` real,
	`delivery_area` text DEFAULT '' NOT NULL,
	`distance_km` real,
	`earning` integer,
	`duration_minutes` real,
	`grouped_order_count` integer DEFAULT 1 NOT NULL,
	`quality` text DEFAULT 'normal' NOT NULL,
	`latitude` real,
	`longitude` real,
	FOREIGN KEY (`seller_id`) REFERENCES `points`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `seller_visits_seller_time` ON `seller_visits` (`seller_id`,`timestamp`);--> statement-breakpoint
CREATE INDEX `seller_visits_time` ON `seller_visits` (`timestamp`);