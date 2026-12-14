CREATE TABLE `user_settings` (
	`user_id` text PRIMARY KEY NOT NULL,
	`grid` text DEFAULT 'world' NOT NULL,
	`monthly_budget_wh` real,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
