CREATE TABLE `automation_run_steps` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`run_id` text NOT NULL,
	`step_index` integer NOT NULL,
	`step_type` text NOT NULL,
	`status` text NOT NULL,
	`started_at` integer,
	`finished_at` integer,
	`message` text,
	`details_json` text,
	FOREIGN KEY (`run_id`) REFERENCES `automation_runs`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_steps_run` ON `automation_run_steps` (`run_id`);--> statement-breakpoint
CREATE TABLE `automation_runs` (
	`id` text PRIMARY KEY NOT NULL,
	`automation_id` text,
	`automation_name` text NOT NULL,
	`status` text NOT NULL,
	`variables_json` text,
	`started_at` integer NOT NULL,
	`finished_at` integer,
	`error` text,
	`summary_json` text
);
--> statement-breakpoint
CREATE INDEX `idx_runs_started` ON `automation_runs` ("started_at" DESC);--> statement-breakpoint
CREATE TABLE `automations` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`description` text,
	`definition_json` text NOT NULL,
	`is_template` integer DEFAULT 0 NOT NULL,
	`template_category` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `operations` (
	`id` text PRIMARY KEY NOT NULL,
	`run_id` text,
	`op_type` text NOT NULL,
	`source_path` text,
	`target_path` text,
	`status` text NOT NULL,
	`undo_token` text,
	`undo_payload_json` text,
	`created_at` integer NOT NULL,
	`message` text
);
--> statement-breakpoint
CREATE INDEX `idx_ops_run` ON `operations` (`run_id`);--> statement-breakpoint
CREATE TABLE `profile_launches` (
	`id` text PRIMARY KEY NOT NULL,
	`profile_id` text,
	`profile_name` text NOT NULL,
	`launched_at` integer NOT NULL,
	`status` text NOT NULL,
	`missing_apps_json` text
);
--> statement-breakpoint
CREATE TABLE `safe_roots` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`path` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `safe_roots_path_unique` ON `safe_roots` (`path`);--> statement-breakpoint
CREATE TABLE `settings` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `work_profiles` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`description` text,
	`definition_json` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
