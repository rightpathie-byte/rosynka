CREATE TABLE `ai_cache` (
	`scope` text NOT NULL,
	`key` text NOT NULL,
	`lang` text NOT NULL,
	`catalog_version` text NOT NULL,
	`answer` text NOT NULL,
	`created_at` integer NOT NULL,
	PRIMARY KEY(`scope`, `key`, `lang`)
);
--> statement-breakpoint
CREATE TABLE `ai_dialogs` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`customer_id` text NOT NULL,
	`status` text NOT NULL,
	`context` text,
	`unknown_count` integer DEFAULT 0 NOT NULL,
	`handover_at` integer,
	`manager_tg_id` integer,
	`last_at` integer NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `ai_dialogs_status_idx` ON `ai_dialogs` (`tenant_id`,`status`,`last_at`);--> statement-breakpoint
CREATE UNIQUE INDEX `ai_dialogs_customer_uq` ON `ai_dialogs` (`customer_id`);--> statement-breakpoint
CREATE TABLE `ai_handover_msgs` (
	`tenant_id` text NOT NULL,
	`manager_tg_id` integer NOT NULL,
	`tg_message_id` integer NOT NULL,
	`dialog_id` text NOT NULL,
	PRIMARY KEY(`manager_tg_id`, `tg_message_id`),
	FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `ai_messages` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`dialog_id` text NOT NULL,
	`role` text NOT NULL,
	`text` text NOT NULL,
	`product_ids` text,
	`channel` text NOT NULL,
	`tg_message_id` integer,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `ai_messages_dialog_idx` ON `ai_messages` (`dialog_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `ai_unknown` (
	`tenant_id` text NOT NULL,
	`question_key` text NOT NULL,
	`sample` text NOT NULL,
	`count` integer NOT NULL,
	`last_at` integer NOT NULL,
	PRIMARY KEY(`tenant_id`, `question_key`),
	FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `ai_usage` (
	`tenant_id` text NOT NULL,
	`day` text NOT NULL,
	`customer_id` text NOT NULL,
	`count` integer NOT NULL,
	`tokens` integer NOT NULL,
	PRIMARY KEY(`tenant_id`, `day`, `customer_id`),
	FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `banners` (
	`id` text NOT NULL,
	`tenant_id` text NOT NULL,
	`image` text NOT NULL,
	`title_uk` text NOT NULL,
	`title_en` text NOT NULL,
	`link` text NOT NULL,
	`sort` integer NOT NULL,
	PRIMARY KEY(`tenant_id`, `id`),
	FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `banners_tenant_sort_idx` ON `banners` (`tenant_id`,`sort`);--> statement-breakpoint
CREATE TABLE `bot_state` (
	`tg_id` integer PRIMARY KEY NOT NULL,
	`awaiting` text NOT NULL,
	`ref_id` text,
	`expires_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `broadcasts` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`audience` text NOT NULL,
	`text_uk` text NOT NULL,
	`text_en` text NOT NULL,
	`image` text,
	`button` text,
	`status` text NOT NULL,
	`total` integer NOT NULL,
	`sent` integer DEFAULT 0 NOT NULL,
	`failed` integer DEFAULT 0 NOT NULL,
	`clicks` integer DEFAULT 0 NOT NULL,
	`cursor` text,
	`created_by` integer NOT NULL,
	`created_at` integer NOT NULL,
	`finished_at` integer,
	FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `broadcasts_tenant_idx` ON `broadcasts` (`tenant_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `cart_items` (
	`tenant_id` text NOT NULL,
	`cart_id` text NOT NULL,
	`variant_id` text NOT NULL,
	`qty` integer NOT NULL,
	`added_at` integer NOT NULL,
	PRIMARY KEY(`cart_id`, `variant_id`),
	FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `carts` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`customer_id` text NOT NULL,
	`promo_code` text,
	`updated_at` integer NOT NULL,
	`reminded_at` integer,
	FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `carts_customer_uq` ON `carts` (`customer_id`);--> statement-breakpoint
CREATE INDEX `carts_updated_idx` ON `carts` (`updated_at`);--> statement-breakpoint
CREATE TABLE `categories` (
	`id` text NOT NULL,
	`tenant_id` text NOT NULL,
	`name_uk` text NOT NULL,
	`name_en` text NOT NULL,
	`icon` text NOT NULL,
	`tint` text NOT NULL,
	`sort` integer NOT NULL,
	PRIMARY KEY(`tenant_id`, `id`),
	FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `categories_tenant_sort_idx` ON `categories` (`tenant_id`,`sort`);--> statement-breakpoint
CREATE TABLE `customers` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`tg_id` integer NOT NULL,
	`name` text NOT NULL,
	`phone` text,
	`last_delivery` text,
	`news_opt_in` integer DEFAULT false NOT NULL,
	`cart_remind_opt_in` integer DEFAULT false NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`tg_id`) REFERENCES `users`(`tg_id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `customers_tenant_tg_uq` ON `customers` (`tenant_id`,`tg_id`);--> statement-breakpoint
CREATE TABLE `daily_stats` (
	`day` text NOT NULL,
	`key` text NOT NULL,
	`value` integer NOT NULL,
	PRIMARY KEY(`day`, `key`)
);
--> statement-breakpoint
CREATE TABLE `demo_overrides` (
	`tenant_id` text NOT NULL,
	`ref_id` text NOT NULL,
	`data` text NOT NULL,
	`updated_at` integer NOT NULL,
	PRIMARY KEY(`tenant_id`, `ref_id`),
	FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `favorites` (
	`tenant_id` text NOT NULL,
	`customer_id` text NOT NULL,
	`product_id` text NOT NULL,
	`created_at` integer NOT NULL,
	PRIMARY KEY(`customer_id`, `product_id`),
	FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `invites` (
	`token` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`role` text NOT NULL,
	`created_by` integer NOT NULL,
	`expires_at` integer NOT NULL,
	`used_by` integer,
	`used_at` integer,
	FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `kb_articles` (
	`id` text NOT NULL,
	`tenant_id` text NOT NULL,
	`section` text NOT NULL,
	`title_uk` text NOT NULL,
	`title_en` text NOT NULL,
	`body_uk` text NOT NULL,
	`body_en` text NOT NULL,
	`visible` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	PRIMARY KEY(`tenant_id`, `id`),
	FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `kb_articles_section_idx` ON `kb_articles` (`tenant_id`,`section`);--> statement-breakpoint
CREATE TABLE `memberships` (
	`tenant_id` text NOT NULL,
	`tg_id` integer NOT NULL,
	`role` text NOT NULL,
	`created_at` integer NOT NULL,
	PRIMARY KEY(`tenant_id`, `tg_id`),
	FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`tg_id`) REFERENCES `users`(`tg_id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `order_events` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`order_id` text NOT NULL,
	`status` text NOT NULL,
	`by_tg_id` integer,
	`note` text,
	`at` integer NOT NULL,
	FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `order_events_order_idx` ON `order_events` (`order_id`,`at`);--> statement-breakpoint
CREATE TABLE `order_items` (
	`tenant_id` text NOT NULL,
	`order_id` text NOT NULL,
	`variant_id` text NOT NULL,
	`product_id` text NOT NULL,
	`name_uk` text NOT NULL,
	`name_en` text NOT NULL,
	`label_uk` text NOT NULL,
	`label_en` text NOT NULL,
	`price` integer NOT NULL,
	`qty` integer NOT NULL,
	`image` text,
	PRIMARY KEY(`order_id`, `variant_id`),
	FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `orders` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`no` integer NOT NULL,
	`customer_id` text NOT NULL,
	`status` text NOT NULL,
	`payment_method` text NOT NULL,
	`items_total` integer NOT NULL,
	`discount` integer NOT NULL,
	`delivery_cost` integer,
	`total` integer NOT NULL,
	`promo_code` text,
	`contact_name` text NOT NULL,
	`phone` text NOT NULL,
	`delivery` text NOT NULL,
	`comment` text,
	`ttn` text,
	`cancel_reason` text,
	`hold_until` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `orders_tenant_status_idx` ON `orders` (`tenant_id`,`status`,`created_at`);--> statement-breakpoint
CREATE INDEX `orders_customer_idx` ON `orders` (`customer_id`,`created_at`);--> statement-breakpoint
CREATE UNIQUE INDEX `orders_tenant_no_uq` ON `orders` (`tenant_id`,`no`);--> statement-breakpoint
CREATE INDEX `orders_hold_idx` ON `orders` (`status`,`hold_until`);--> statement-breakpoint
CREATE TABLE `payment_events` (
	`provider` text NOT NULL,
	`invoice_id` text NOT NULL,
	`modified_at` integer NOT NULL,
	`status` text NOT NULL,
	`received_at` integer NOT NULL,
	PRIMARY KEY(`provider`, `invoice_id`, `modified_at`, `status`)
);
--> statement-breakpoint
CREATE TABLE `payments` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`order_id` text NOT NULL,
	`provider` text NOT NULL,
	`invoice_id` text,
	`status` text NOT NULL,
	`amount` integer NOT NULL,
	`page_url` text,
	`failure_reason` text,
	`refund_status` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `payments_invoice_uq` ON `payments` (`provider`,`invoice_id`);--> statement-breakpoint
CREATE INDEX `payments_status_updated_idx` ON `payments` (`status`,`updated_at`);--> statement-breakpoint
CREATE TABLE `product_images` (
	`id` text NOT NULL,
	`tenant_id` text NOT NULL,
	`product_id` text NOT NULL,
	`sort` integer NOT NULL,
	`src` text NOT NULL,
	`w` integer NOT NULL,
	`h` integer NOT NULL,
	PRIMARY KEY(`tenant_id`, `id`),
	FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `product_images_product_idx` ON `product_images` (`tenant_id`,`product_id`,`sort`);--> statement-breakpoint
CREATE TABLE `products` (
	`id` text NOT NULL,
	`tenant_id` text NOT NULL,
	`category_id` text NOT NULL,
	`name_uk` text NOT NULL,
	`name_en` text NOT NULL,
	`short_uk` text NOT NULL,
	`short_en` text NOT NULL,
	`desc_uk` text NOT NULL,
	`desc_en` text NOT NULL,
	`usage_uk` text NOT NULL,
	`usage_en` text NOT NULL,
	`ingredients` text NOT NULL,
	`cautions_uk` text NOT NULL,
	`cautions_en` text NOT NULL,
	`skin_types` integer NOT NULL,
	`concerns` integer NOT NULL,
	`badges` integer NOT NULL,
	`visible` integer NOT NULL,
	`popularity` integer NOT NULL,
	`sort` integer NOT NULL,
	`search_text` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	PRIMARY KEY(`tenant_id`, `id`),
	FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `products_category_idx` ON `products` (`tenant_id`,`category_id`,`visible`);--> statement-breakpoint
CREATE INDEX `products_popularity_idx` ON `products` (`tenant_id`,`popularity`);--> statement-breakpoint
CREATE TABLE `promo_codes` (
	`id` text NOT NULL,
	`tenant_id` text NOT NULL,
	`code` text NOT NULL,
	`type` text NOT NULL,
	`value` integer NOT NULL,
	`min_total` integer,
	`category_id` text,
	`valid_until` integer,
	`max_uses` integer,
	`once_per_customer` integer NOT NULL,
	`active` integer NOT NULL,
	`used_count` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL,
	PRIMARY KEY(`tenant_id`, `id`),
	FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `promo_codes_code_uq` ON `promo_codes` (`tenant_id`,`code`);--> statement-breakpoint
CREATE TABLE `promo_uses` (
	`tenant_id` text NOT NULL,
	`promo_id` text NOT NULL,
	`customer_id` text NOT NULL,
	`order_id` text NOT NULL,
	`at` integer NOT NULL,
	PRIMARY KEY(`promo_id`, `order_id`),
	FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `promo_uses_customer_idx` ON `promo_uses` (`promo_id`,`customer_id`);--> statement-breakpoint
CREATE TABLE `scheduled_jobs` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`kind` text NOT NULL,
	`ref_id` text NOT NULL,
	`run_at` integer NOT NULL,
	`status` text NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL,
	`payload` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `scheduled_jobs_status_run_idx` ON `scheduled_jobs` (`status`,`run_at`);--> statement-breakpoint
CREATE UNIQUE INDEX `scheduled_jobs_kind_ref_uq` ON `scheduled_jobs` (`kind`,`ref_id`);--> statement-breakpoint
CREATE TABLE `stock_overrides` (
	`tenant_id` text NOT NULL,
	`variant_id` text NOT NULL,
	`stock` integer NOT NULL,
	`reserved` integer NOT NULL,
	PRIMARY KEY(`tenant_id`, `variant_id`),
	FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "stock_overrides_stock_ck" CHECK("stock_overrides"."stock" >= 0 AND "stock_overrides"."reserved" >= 0 AND "stock_overrides"."reserved" <= "stock_overrides"."stock")
);
--> statement-breakpoint
CREATE TABLE `tenants` (
	`id` text PRIMARY KEY NOT NULL,
	`mode` text NOT NULL,
	`owner_tg_id` integer,
	`preset` text NOT NULL,
	`name` text NOT NULL,
	`settings` text NOT NULL,
	`materialized` integer DEFAULT 0 NOT NULL,
	`seed` integer NOT NULL,
	`demo_day` text,
	`demo_view` text DEFAULT 'buyer' NOT NULL,
	`demo_changes` integer DEFAULT 0 NOT NULL,
	`sheets_id` text,
	`last_active_at` integer NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `tenants_owner_uq` ON `tenants` (`owner_tg_id`);--> statement-breakpoint
CREATE INDEX `tenants_last_active_idx` ON `tenants` (`last_active_at`);--> statement-breakpoint
CREATE TABLE `users` (
	`tg_id` integer PRIMARY KEY NOT NULL,
	`lang` text NOT NULL,
	`first_name` text NOT NULL,
	`username` text,
	`bot_blocked` integer DEFAULT false NOT NULL,
	`created_at` integer NOT NULL,
	`last_seen_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `variants` (
	`id` text NOT NULL,
	`tenant_id` text NOT NULL,
	`product_id` text NOT NULL,
	`label_uk` text NOT NULL,
	`label_en` text NOT NULL,
	`amount` integer NOT NULL,
	`unit` text NOT NULL,
	`price` integer NOT NULL,
	`old_price` integer,
	`stock` integer NOT NULL,
	`reserved` integer DEFAULT 0 NOT NULL,
	`sku` text,
	`sort` integer NOT NULL,
	PRIMARY KEY(`tenant_id`, `id`),
	FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "variants_stock_ck" CHECK("variants"."stock" >= 0 AND "variants"."reserved" >= 0 AND "variants"."reserved" <= "variants"."stock")
);
--> statement-breakpoint
CREATE INDEX `variants_product_idx` ON `variants` (`tenant_id`,`product_id`,`sort`);