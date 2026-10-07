CREATE TABLE `standing_sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`hotspot_key` text NOT NULL,
	`name` text NOT NULL,
	`seller_ids` text NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`started_at` text NOT NULL,
	`ended_at` text,
	`income` integer,
	`fuel` integer,
	`km` real,
	`orders` integer,
	`day_of_week` integer NOT NULL,
	`slot` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `one_active_standing` ON `standing_sessions` (`status`) WHERE "standing_sessions"."status" = 'active';--> statement-breakpoint
CREATE INDEX `standing_context` ON `standing_sessions` (`day_of_week`,`slot`,`started_at`);