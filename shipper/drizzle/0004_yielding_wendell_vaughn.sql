CREATE TABLE `hotspot_recommendations` (
	`id` text PRIMARY KEY NOT NULL,
	`hotspot_key` text NOT NULL,
	`name` text NOT NULL,
	`score` real NOT NULL,
	`created_at` text NOT NULL,
	`expires_at` text NOT NULL,
	`window_start` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `recommendation_window` ON `hotspot_recommendations` (`hotspot_key`,`window_start`);--> statement-breakpoint
CREATE INDEX `recommendation_created_at` ON `hotspot_recommendations` (`created_at`);--> statement-breakpoint
CREATE TABLE `hotspot_recommendation_sellers` (
	`recommendation_id` text NOT NULL,
	`seller_id` text NOT NULL,
	PRIMARY KEY(`recommendation_id`, `seller_id`),
	FOREIGN KEY (`recommendation_id`) REFERENCES `hotspot_recommendations`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `recommendation_seller` ON `hotspot_recommendation_sellers` (`seller_id`);--> statement-breakpoint
ALTER TABLE `seller_visits` ADD `details_recorded` integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE `seller_visits` ADD `gps_accuracy` real;--> statement-breakpoint
ALTER TABLE `seller_visits` ADD `gps_timestamp` text;