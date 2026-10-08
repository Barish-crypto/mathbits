ALTER TABLE `hotspot_recommendations` ADD `predicted_30` real;--> statement-breakpoint
ALTER TABLE `hotspot_recommendations` ADD `predicted_60` real;--> statement-breakpoint
ALTER TABLE `hotspot_recommendations` ADD `confidence` real;--> statement-breakpoint
ALTER TABLE `standing_sessions` ADD `recommendation_id` text REFERENCES hotspot_recommendations(id) ON DELETE SET NULL;
