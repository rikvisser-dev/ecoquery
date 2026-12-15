CREATE TABLE `chat_import` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`provider` text NOT NULL,
	`file_name` text NOT NULL,
	`conversations` integer NOT NULL,
	`responses` integer NOT NULL,
	`first_date` text,
	`last_date` text,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `chat_import_user_idx` ON `chat_import` (`user_id`);--> statement-breakpoint
CREATE TABLE `usage_entry` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` text NOT NULL,
	`date` text NOT NULL,
	`source` text NOT NULL,
	`import_id` text,
	`tool` text NOT NULL,
	`kind` text NOT NULL,
	`model` text,
	`count` integer NOT NULL,
	`energy_wh` real NOT NULL,
	`note` text,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`import_id`) REFERENCES `chat_import`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `usage_entry_user_date_idx` ON `usage_entry` (`user_id`,`date`);--> statement-breakpoint
CREATE INDEX `usage_entry_import_idx` ON `usage_entry` (`import_id`);--> statement-breakpoint
CREATE TABLE `user_settings` (
	`user_id` text PRIMARY KEY NOT NULL,
	`grid` text DEFAULT 'world' NOT NULL,
	`monthly_budget_wh` real,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL
);
