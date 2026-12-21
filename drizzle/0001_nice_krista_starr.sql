ALTER TABLE `operations` ADD `undo_status` text;--> statement-breakpoint
ALTER TABLE `operations` ADD `undone_at` integer;--> statement-breakpoint
UPDATE `operations` SET `undo_status` = 'available' WHERE `undo_token` IS NOT NULL;