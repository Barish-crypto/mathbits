CREATE TABLE `shifts` (
	`id` text PRIMARY KEY NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`started_at` text NOT NULL,
	`ended_at` text,
	`start_km` real NOT NULL,
	`end_km` real,
	`income` integer,
	`fuel` integer,
	`orders` integer,
	`area` text NOT NULL,
	`notes` text DEFAULT '' NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `one_active_shift` ON `shifts` (`status`) WHERE "shifts"."status" = 'active';--> statement-breakpoint
CREATE TABLE `waits` (
	`id` text PRIMARY KEY NOT NULL,
	`shift_id` text NOT NULL,
	`point_id` text,
	`point_name` text DEFAULT '' NOT NULL,
	`minutes` integer NOT NULL,
	`area` text NOT NULL,
	`notes` text DEFAULT '' NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`shift_id`) REFERENCES `shifts`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`point_id`) REFERENCES `points`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `waits_shift_id` ON `waits` (`shift_id`);