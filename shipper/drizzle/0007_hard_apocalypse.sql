CREATE TABLE `hotspot_snapshots` (
	`id` text PRIMARY KEY NOT NULL,
	`area_cell` text NOT NULL,
	`time_slot` integer NOT NULL,
	`payload` text NOT NULL,
	`generated_at` text NOT NULL,
	`expires_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `snapshots_cell_time` ON `hotspot_snapshots` (`area_cell`,`time_slot`);--> statement-breakpoint
CREATE TABLE `profiles` (
	`id` text PRIMARY KEY NOT NULL,
	`display_name` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`contribute_to_aggregate` integer DEFAULT 0 NOT NULL,
	`migration_completed_at` text
);
--> statement-breakpoint
CREATE TABLE `sync_receipts` (
	`owner_id` text NOT NULL,
	`operation_id` text NOT NULL,
	`result` text NOT NULL,
	`created_at` text NOT NULL,
	PRIMARY KEY(`owner_id`, `operation_id`),
	FOREIGN KEY (`owner_id`) REFERENCES `profiles`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
DROP INDEX `recommendation_window`;--> statement-breakpoint
ALTER TABLE `hotspot_recommendations` ADD `updated_at` text;--> statement-breakpoint
ALTER TABLE `hotspot_recommendations` ADD `owner_id` text REFERENCES profiles(id) ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE `hotspot_recommendations` ADD `deleted_at` text;--> statement-breakpoint
ALTER TABLE `hotspot_recommendations` ADD `row_version` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
CREATE INDEX `recommendation_owner_time` ON `hotspot_recommendations` (`owner_id`,`created_at`);--> statement-breakpoint
CREATE UNIQUE INDEX `recommendation_window` ON `hotspot_recommendations` (`owner_id`,`hotspot_key`,`window_start`);--> statement-breakpoint
DROP INDEX `one_active_shift`;--> statement-breakpoint
ALTER TABLE `shifts` ADD `updated_at` text;--> statement-breakpoint
ALTER TABLE `shifts` ADD `created_at` text;--> statement-breakpoint
ALTER TABLE `shifts` ADD `owner_id` text REFERENCES profiles(id) ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE `shifts` ADD `deleted_at` text;--> statement-breakpoint
ALTER TABLE `shifts` ADD `row_version` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
CREATE INDEX `shifts_owner_time` ON `shifts` (`owner_id`,`started_at`);--> statement-breakpoint
CREATE UNIQUE INDEX `one_active_shift` ON `shifts` (`owner_id`,`status`) WHERE "shifts"."status" = 'active' AND "shifts"."deleted_at" IS NULL;--> statement-breakpoint
DROP INDEX `one_active_standing`;--> statement-breakpoint
ALTER TABLE `standing_sessions` ADD `updated_at` text;--> statement-breakpoint
ALTER TABLE `standing_sessions` ADD `created_at` text;--> statement-breakpoint
ALTER TABLE `standing_sessions` ADD `owner_id` text REFERENCES profiles(id) ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE `standing_sessions` ADD `deleted_at` text;--> statement-breakpoint
ALTER TABLE `standing_sessions` ADD `row_version` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
CREATE INDEX `standing_owner_time` ON `standing_sessions` (`owner_id`,`started_at`);--> statement-breakpoint
CREATE UNIQUE INDEX `one_active_standing` ON `standing_sessions` (`owner_id`,`status`) WHERE "standing_sessions"."status" = 'active' AND "standing_sessions"."deleted_at" IS NULL;--> statement-breakpoint
ALTER TABLE `points` ADD `created_at` text;--> statement-breakpoint
ALTER TABLE `points` ADD `owner_id` text REFERENCES profiles(id) ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE `points` ADD `deleted_at` text;--> statement-breakpoint
ALTER TABLE `points` ADD `row_version` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
CREATE INDEX `points_owner_updated` ON `points` (`owner_id`,`updated_at`);--> statement-breakpoint
ALTER TABLE `hotspot_recommendation_sellers` ADD `updated_at` text;--> statement-breakpoint
ALTER TABLE `hotspot_recommendation_sellers` ADD `owner_id` text REFERENCES profiles(id) ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE `hotspot_recommendation_sellers` ADD `deleted_at` text;--> statement-breakpoint
ALTER TABLE `hotspot_recommendation_sellers` ADD `row_version` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `seller_visits` ADD `updated_at` text;--> statement-breakpoint
ALTER TABLE `seller_visits` ADD `created_at` text;--> statement-breakpoint
ALTER TABLE `seller_visits` ADD `owner_id` text REFERENCES profiles(id) ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE `seller_visits` ADD `deleted_at` text;--> statement-breakpoint
ALTER TABLE `seller_visits` ADD `row_version` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
CREATE INDEX `visits_owner_time` ON `seller_visits` (`owner_id`,`timestamp`);--> statement-breakpoint
ALTER TABLE `waits` ADD `updated_at` text;--> statement-breakpoint
ALTER TABLE `waits` ADD `owner_id` text REFERENCES profiles(id) ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE `waits` ADD `deleted_at` text;--> statement-breakpoint
ALTER TABLE `waits` ADD `row_version` integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
CREATE TRIGGER points_require_owner BEFORE INSERT ON points WHEN NEW.owner_id IS NULL BEGIN SELECT RAISE(ABORT,'owner required'); END;
--> statement-breakpoint
CREATE TRIGGER points_immutable_owner BEFORE UPDATE OF owner_id ON points WHEN OLD.owner_id IS NOT NULL AND NEW.owner_id IS NOT OLD.owner_id BEGIN SELECT RAISE(ABORT,'owner immutable'); END;

--> statement-breakpoint
CREATE TRIGGER seller_visits_require_owner BEFORE INSERT ON seller_visits WHEN NEW.owner_id IS NULL BEGIN SELECT RAISE(ABORT,'owner required'); END;
--> statement-breakpoint
CREATE TRIGGER seller_visits_immutable_owner BEFORE UPDATE OF owner_id ON seller_visits WHEN OLD.owner_id IS NOT NULL AND NEW.owner_id IS NOT OLD.owner_id BEGIN SELECT RAISE(ABORT,'owner immutable'); END;

--> statement-breakpoint
CREATE TRIGGER shifts_require_owner BEFORE INSERT ON shifts WHEN NEW.owner_id IS NULL BEGIN SELECT RAISE(ABORT,'owner required'); END;
--> statement-breakpoint
CREATE TRIGGER shifts_immutable_owner BEFORE UPDATE OF owner_id ON shifts WHEN OLD.owner_id IS NOT NULL AND NEW.owner_id IS NOT OLD.owner_id BEGIN SELECT RAISE(ABORT,'owner immutable'); END;

--> statement-breakpoint
CREATE TRIGGER waits_require_owner BEFORE INSERT ON waits WHEN NEW.owner_id IS NULL BEGIN SELECT RAISE(ABORT,'owner required'); END;
--> statement-breakpoint
CREATE TRIGGER waits_immutable_owner BEFORE UPDATE OF owner_id ON waits WHEN OLD.owner_id IS NOT NULL AND NEW.owner_id IS NOT OLD.owner_id BEGIN SELECT RAISE(ABORT,'owner immutable'); END;

--> statement-breakpoint
CREATE TRIGGER standing_sessions_require_owner BEFORE INSERT ON standing_sessions WHEN NEW.owner_id IS NULL BEGIN SELECT RAISE(ABORT,'owner required'); END;
--> statement-breakpoint
CREATE TRIGGER standing_sessions_immutable_owner BEFORE UPDATE OF owner_id ON standing_sessions WHEN OLD.owner_id IS NOT NULL AND NEW.owner_id IS NOT OLD.owner_id BEGIN SELECT RAISE(ABORT,'owner immutable'); END;

--> statement-breakpoint
CREATE TRIGGER hotspot_recommendations_require_owner BEFORE INSERT ON hotspot_recommendations WHEN NEW.owner_id IS NULL BEGIN SELECT RAISE(ABORT,'owner required'); END;
--> statement-breakpoint
CREATE TRIGGER hotspot_recommendations_immutable_owner BEFORE UPDATE OF owner_id ON hotspot_recommendations WHEN OLD.owner_id IS NOT NULL AND NEW.owner_id IS NOT OLD.owner_id BEGIN SELECT RAISE(ABORT,'owner immutable'); END;

--> statement-breakpoint
CREATE TRIGGER hotspot_recommendation_sellers_require_owner BEFORE INSERT ON hotspot_recommendation_sellers WHEN NEW.owner_id IS NULL BEGIN SELECT RAISE(ABORT,'owner required'); END;
--> statement-breakpoint
CREATE TRIGGER hotspot_recommendation_sellers_immutable_owner BEFORE UPDATE OF owner_id ON hotspot_recommendation_sellers WHEN OLD.owner_id IS NOT NULL AND NEW.owner_id IS NOT OLD.owner_id BEGIN SELECT RAISE(ABORT,'owner immutable'); END;

--> statement-breakpoint
CREATE TRIGGER seller_visits_seller_id_insert BEFORE INSERT ON seller_visits WHEN NEW.owner_id IS NOT NULL AND NEW.seller_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM points WHERE id=NEW.seller_id AND owner_id=NEW.owner_id) BEGIN SELECT RAISE(ABORT,'parent ownership mismatch'); END;

--> statement-breakpoint
CREATE TRIGGER seller_visits_seller_id_update BEFORE UPDATE ON seller_visits WHEN NEW.owner_id IS NOT NULL AND NEW.seller_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM points WHERE id=NEW.seller_id AND owner_id=NEW.owner_id) BEGIN SELECT RAISE(ABORT,'parent ownership mismatch'); END;

--> statement-breakpoint
CREATE TRIGGER waits_shift_id_insert BEFORE INSERT ON waits WHEN NEW.owner_id IS NOT NULL AND NEW.shift_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM shifts WHERE id=NEW.shift_id AND owner_id=NEW.owner_id) BEGIN SELECT RAISE(ABORT,'parent ownership mismatch'); END;

--> statement-breakpoint
CREATE TRIGGER waits_shift_id_update BEFORE UPDATE ON waits WHEN NEW.owner_id IS NOT NULL AND NEW.shift_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM shifts WHERE id=NEW.shift_id AND owner_id=NEW.owner_id) BEGIN SELECT RAISE(ABORT,'parent ownership mismatch'); END;

--> statement-breakpoint
CREATE TRIGGER waits_point_id_insert BEFORE INSERT ON waits WHEN NEW.owner_id IS NOT NULL AND NEW.point_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM points WHERE id=NEW.point_id AND owner_id=NEW.owner_id) BEGIN SELECT RAISE(ABORT,'parent ownership mismatch'); END;

--> statement-breakpoint
CREATE TRIGGER waits_point_id_update BEFORE UPDATE ON waits WHEN NEW.owner_id IS NOT NULL AND NEW.point_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM points WHERE id=NEW.point_id AND owner_id=NEW.owner_id) BEGIN SELECT RAISE(ABORT,'parent ownership mismatch'); END;

--> statement-breakpoint
CREATE TRIGGER standing_sessions_recommendation_id_insert BEFORE INSERT ON standing_sessions WHEN NEW.owner_id IS NOT NULL AND NEW.recommendation_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM hotspot_recommendations WHERE id=NEW.recommendation_id AND owner_id=NEW.owner_id) BEGIN SELECT RAISE(ABORT,'parent ownership mismatch'); END;

--> statement-breakpoint
CREATE TRIGGER standing_sessions_recommendation_id_update BEFORE UPDATE ON standing_sessions WHEN NEW.owner_id IS NOT NULL AND NEW.recommendation_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM hotspot_recommendations WHERE id=NEW.recommendation_id AND owner_id=NEW.owner_id) BEGIN SELECT RAISE(ABORT,'parent ownership mismatch'); END;

--> statement-breakpoint
CREATE TRIGGER hotspot_recommendation_sellers_recommendation_id_insert BEFORE INSERT ON hotspot_recommendation_sellers WHEN NEW.owner_id IS NOT NULL AND NEW.recommendation_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM hotspot_recommendations WHERE id=NEW.recommendation_id AND owner_id=NEW.owner_id) BEGIN SELECT RAISE(ABORT,'parent ownership mismatch'); END;

--> statement-breakpoint
CREATE TRIGGER hotspot_recommendation_sellers_recommendation_id_update BEFORE UPDATE ON hotspot_recommendation_sellers WHEN NEW.owner_id IS NOT NULL AND NEW.recommendation_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM hotspot_recommendations WHERE id=NEW.recommendation_id AND owner_id=NEW.owner_id) BEGIN SELECT RAISE(ABORT,'parent ownership mismatch'); END;

--> statement-breakpoint
CREATE TRIGGER hotspot_recommendation_sellers_seller_id_insert BEFORE INSERT ON hotspot_recommendation_sellers WHEN NEW.owner_id IS NOT NULL AND NEW.seller_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM points WHERE id=NEW.seller_id AND owner_id=NEW.owner_id) BEGIN SELECT RAISE(ABORT,'parent ownership mismatch'); END;

--> statement-breakpoint
CREATE TRIGGER hotspot_recommendation_sellers_seller_id_update BEFORE UPDATE ON hotspot_recommendation_sellers WHEN NEW.owner_id IS NOT NULL AND NEW.seller_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM points WHERE id=NEW.seller_id AND owner_id=NEW.owner_id) BEGIN SELECT RAISE(ABORT,'parent ownership mismatch'); END;

--> statement-breakpoint
CREATE TRIGGER standing_member_owner BEFORE INSERT ON standing_sessions WHEN EXISTS(SELECT 1 FROM json_each(NEW.seller_ids) j WHERE NOT EXISTS(SELECT 1 FROM points WHERE id=j.value AND owner_id=NEW.owner_id)) BEGIN SELECT RAISE(ABORT,'member ownership mismatch'); END;
--> statement-breakpoint
CREATE TRIGGER points_soft_delete AFTER UPDATE OF deleted_at ON points WHEN OLD.deleted_at IS NULL AND NEW.deleted_at IS NOT NULL BEGIN UPDATE seller_visits SET deleted_at=NEW.deleted_at,row_version=row_version+1 WHERE seller_id=NEW.id AND owner_id=NEW.owner_id AND deleted_at IS NULL; UPDATE waits SET point_id=NULL WHERE point_id=NEW.id AND owner_id=NEW.owner_id; END;
--> statement-breakpoint
CREATE TRIGGER shifts_soft_delete AFTER UPDATE OF deleted_at ON shifts WHEN OLD.deleted_at IS NULL AND NEW.deleted_at IS NOT NULL BEGIN UPDATE waits SET deleted_at=NEW.deleted_at,row_version=row_version+1 WHERE shift_id=NEW.id AND owner_id=NEW.owner_id AND deleted_at IS NULL; END;

--> statement-breakpoint
CREATE TRIGGER points_tombstone_immutable BEFORE UPDATE OF deleted_at ON points WHEN OLD.deleted_at IS NOT NULL AND NEW.deleted_at IS NULL BEGIN SELECT RAISE(ABORT, 'Deleted record cannot be restored'); END;

--> statement-breakpoint
CREATE TRIGGER shifts_tombstone_immutable BEFORE UPDATE OF deleted_at ON shifts WHEN OLD.deleted_at IS NOT NULL AND NEW.deleted_at IS NULL BEGIN SELECT RAISE(ABORT, 'Deleted record cannot be restored'); END;

--> statement-breakpoint
CREATE TRIGGER seller_visits_tombstone_immutable BEFORE UPDATE OF deleted_at ON seller_visits WHEN OLD.deleted_at IS NOT NULL AND NEW.deleted_at IS NULL BEGIN SELECT RAISE(ABORT, 'Deleted record cannot be restored'); END;

--> statement-breakpoint
CREATE TRIGGER waits_tombstone_immutable BEFORE UPDATE OF deleted_at ON waits WHEN OLD.deleted_at IS NOT NULL AND NEW.deleted_at IS NULL BEGIN SELECT RAISE(ABORT, 'Deleted record cannot be restored'); END;

--> statement-breakpoint
CREATE TRIGGER hotspot_recommendations_tombstone_immutable BEFORE UPDATE OF deleted_at ON hotspot_recommendations WHEN OLD.deleted_at IS NOT NULL AND NEW.deleted_at IS NULL BEGIN SELECT RAISE(ABORT, 'Deleted record cannot be restored'); END;

--> statement-breakpoint
CREATE TRIGGER hotspot_recommendation_sellers_tombstone_immutable BEFORE UPDATE OF deleted_at ON hotspot_recommendation_sellers WHEN OLD.deleted_at IS NOT NULL AND NEW.deleted_at IS NULL BEGIN SELECT RAISE(ABORT, 'Deleted record cannot be restored'); END;

--> statement-breakpoint
CREATE TRIGGER standing_sessions_tombstone_immutable BEFORE UPDATE OF deleted_at ON standing_sessions WHEN OLD.deleted_at IS NOT NULL AND NEW.deleted_at IS NULL BEGIN SELECT RAISE(ABORT, 'Deleted record cannot be restored'); END;

--> statement-breakpoint
CREATE TRIGGER standing_member_owner_update BEFORE UPDATE OF seller_ids ON standing_sessions WHEN EXISTS(SELECT 1 FROM json_each(NEW.seller_ids) j LEFT JOIN points p ON p.id=j.value WHERE p.owner_id IS NULL OR p.owner_id != NEW.owner_id) BEGIN SELECT RAISE(ABORT, 'Invalid seller ownership'); END;
