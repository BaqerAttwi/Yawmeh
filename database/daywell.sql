-- Daywell: fresh database import for XAMPP MySQL / MariaDB.
-- Import this file from phpMyAdmin > Import.
-- No DROP or TRUNCATE statements. Existing tables/accounts are not overwritten.
-- For an older Daywell database, use npm run db:init to upgrade it instead.
CREATE DATABASE IF NOT EXISTS `daywell` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE `daywell`;
SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS `launch_settings` (
 `id` TINYINT UNSIGNED PRIMARY KEY,
 `signup_mode` ENUM('approval','open') NOT NULL DEFAULT 'approval',
 `signup_device_limit` SMALLINT UNSIGNED NULL,
 `signup_ip_limit` SMALLINT UNSIGNED NULL,
 `signup_blocked_alert` SMALLINT UNSIGNED NULL,
 `ai_user_daily` SMALLINT UNSIGNED NULL,
 `chat_daily` SMALLINT UNSIGNED NULL,
 `receipt_daily` SMALLINT UNSIGNED NULL,
 `global_daily` SMALLINT UNSIGNED NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS `settings` (
 `id` INT PRIMARY KEY,
 `name` VARCHAR(100) NOT NULL DEFAULT 'Alex',
 `email` VARCHAR(254) NOT NULL DEFAULT ''
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
INSERT IGNORE INTO `settings` (`id`) VALUES (1);

CREATE TABLE IF NOT EXISTS `users` (
 `id` INT AUTO_INCREMENT PRIMARY KEY,
 `name` VARCHAR(100) NOT NULL,
 `email` VARCHAR(254) NOT NULL UNIQUE,
 `custom_currencies` JSON NULL,
 `home_currency` VARCHAR(40) NOT NULL DEFAULT 'USD',
 `current_rate` DECIMAL(13,6) NULL,
 `last_currency` VARCHAR(40) NOT NULL DEFAULT 'USD',
 `reminder_email` VARCHAR(254) NOT NULL DEFAULT '',
 `password_hash` VARCHAR(200) NOT NULL,
 `role` ENUM('admin','user') NOT NULL DEFAULT 'user',
 `permissions` JSON NOT NULL,
 `active` BOOLEAN NOT NULL DEFAULT FALSE,
 `payment_status` ENUM('unpaid','paid') NOT NULL DEFAULT 'unpaid',
 `access_expires_at` DATETIME NULL,
 `google_sub` VARCHAR(255) NULL UNIQUE,
 `email_verified` BOOLEAN NOT NULL DEFAULT TRUE,
 `verification_reminded_at` DATETIME NULL,
 `verification_sent_at` DATETIME NULL,
 `verification_pending` BOOLEAN NOT NULL DEFAULT FALSE,
 `last_seen_at` DATETIME NULL,
 `last_login_at` DATETIME NULL,
 `login_count` BIGINT UNSIGNED NOT NULL DEFAULT 0,
 `quiet_start` VARCHAR(5) NOT NULL DEFAULT '',
 `quiet_end` VARCHAR(5) NOT NULL DEFAULT '',
 `report_emails` BOOLEAN NOT NULL DEFAULT FALSE,
 `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `sessions` (
 `token_hash` CHAR(64) PRIMARY KEY,
 `user_id` INT NOT NULL,
 `expires_at` DATETIME NOT NULL,
 INDEX (`user_id`), INDEX (`expires_at`),
 FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `entries` (
 `id` INT AUTO_INCREMENT PRIMARY KEY,
 `user_id` INT NOT NULL,
 `currency` VARCHAR(40) NOT NULL DEFAULT 'USD',
 `exchange_rate` DECIMAL(13,6) NULL,
 `rate_snapshot` JSON NULL,
 `type` ENUM('income','opening','expense','withdrawal') NOT NULL,
 `title` VARCHAR(160) NOT NULL,
 `amount` DECIMAL(12,2) NOT NULL,
 `saved` DECIMAL(12,2) NOT NULL DEFAULT 0,
 `category` VARCHAR(80) NOT NULL DEFAULT 'Other',
 `date` DATE NOT NULL,
 `note` TEXT NOT NULL,
 `voided_on` DATE NULL,
 `void_reason` VARCHAR(500) NOT NULL DEFAULT '',
 `reviewed` BOOLEAN NOT NULL DEFAULT FALSE,
 `category_review_requested` BOOLEAN NOT NULL DEFAULT FALSE,
 `offline_sync_id` CHAR(36) NULL,
 `original_currency` VARCHAR(40) NULL,
 `original_amount` DECIMAL(12,2) NULL,
 `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 INDEX (`user_id`), INDEX (`date`), UNIQUE KEY `entry_offline_sync` (`user_id`, `offline_sync_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `entry_splits` (
 `entry_id` INT NOT NULL,
 `line_number` SMALLINT UNSIGNED NOT NULL,
 `title` VARCHAR(160) NOT NULL,
 `amount` DECIMAL(12,2) NOT NULL,
 `category` VARCHAR(80) NOT NULL,
 PRIMARY KEY (`entry_id`,`line_number`),
 FOREIGN KEY (`entry_id`) REFERENCES `entries` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `items` (
 `id` INT AUTO_INCREMENT PRIMARY KEY,
 `user_id` INT NOT NULL,
 `title` VARCHAR(160) NOT NULL,
 `amount` DECIMAL(12,2) NOT NULL,
 `category` VARCHAR(80) NOT NULL,
 INDEX (`user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `budgets` (
 `id` INT AUTO_INCREMENT PRIMARY KEY,
 `user_id` INT NOT NULL,
 `title` VARCHAR(160) NOT NULL,
 `amount` DECIMAL(12,2) NOT NULL,
 `category` VARCHAR(80) NULL,
 `start` DATE NOT NULL,
 `end` DATE NOT NULL,
 INDEX (`user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `subscriptions` (
 `id` INT AUTO_INCREMENT PRIMARY KEY,
 `user_id` INT NOT NULL,
 `title` VARCHAR(160) NOT NULL,
 `amount` DECIMAL(12,2) NOT NULL,
 `cycle` ENUM('weekly','monthly','yearly') NOT NULL,
 `renewal` DATE NOT NULL,
 `category` VARCHAR(80) NOT NULL,
 `active` BOOLEAN NOT NULL DEFAULT TRUE,
 `rarely_used` BOOLEAN NOT NULL DEFAULT FALSE,
 INDEX (`user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `tasks` (
 `id` INT AUTO_INCREMENT PRIMARY KEY,
 `user_id` INT NOT NULL,
 `title` VARCHAR(160) NOT NULL,
 `category` VARCHAR(80) NOT NULL DEFAULT 'Personal',
 `due` DATE NOT NULL,
 `scheduled_time` VARCHAR(5) NULL,
 `postponements` INT UNSIGNED NOT NULL DEFAULT 0,
 `cancelled` BOOLEAN NOT NULL DEFAULT FALSE,
 `estimate_minutes` INT NOT NULL DEFAULT 0,
 `priority` ENUM('low','medium','high') NOT NULL,
 `note` TEXT NOT NULL,
 `reminder` DATE NULL,
 `completed` BOOLEAN NOT NULL DEFAULT FALSE,
 `completed_on` DATE NULL,
 `recurrence` ENUM('none','daily','weekly') NOT NULL DEFAULT 'none',
 `previous_task_id` INT NULL,
 `offline_sync_id` CHAR(36) NULL,
 UNIQUE KEY `unique_previous_task` (`previous_task_id`),
 UNIQUE KEY `tasks_offline_sync` (`user_id`, `offline_sync_id`),
 INDEX (`user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `subtasks` (
 `id` INT AUTO_INCREMENT PRIMARY KEY,
 `user_id` INT NOT NULL,
 `task_id` INT NOT NULL,
 `title` VARCHAR(160) NOT NULL,
 `completed` BOOLEAN NOT NULL DEFAULT FALSE,
 INDEX (`user_id`), INDEX (`task_id`),
 FOREIGN KEY (`task_id`) REFERENCES `tasks` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `goals` (
 `id` INT AUTO_INCREMENT PRIMARY KEY,
 `user_id` INT NOT NULL,
 `title` VARCHAR(160) NOT NULL,
 `target_amount` DECIMAL(12,2) NOT NULL,
 `target_date` DATE NULL,
 `monthly_amount` DECIMAL(12,2) NOT NULL DEFAULT 0,
 INDEX (`user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `goal_moves` (
 `id` INT AUTO_INCREMENT PRIMARY KEY,
 `user_id` INT NOT NULL,
 `goal_id` INT NOT NULL,
 `kind` ENUM('fund','release') NOT NULL,
 `amount` DECIMAL(12,2) NOT NULL,
 `note` VARCHAR(500) NOT NULL DEFAULT '',
 `date` DATE NOT NULL,
 INDEX (`user_id`), INDEX (`goal_id`),
 FOREIGN KEY (`goal_id`) REFERENCES `goals` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `day_plans` (
 `id` INT AUTO_INCREMENT PRIMARY KEY,
 `user_id` INT NOT NULL,
 `date` DATE NOT NULL,
 `energy` ENUM('low','normal','high') NOT NULL DEFAULT 'normal',
 `top_ids` JSON NOT NULL,
 `went_well` TEXT NOT NULL,
 `tomorrow_help` TEXT NOT NULL,
 `closed_at` VARCHAR(30) NULL,
 UNIQUE KEY `user_day` (`user_id`, `date`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `inbox` (
 `id` INT AUTO_INCREMENT PRIMARY KEY,
 `user_id` INT NOT NULL,
 `text` VARCHAR(1000) NOT NULL,
 `date` DATE NOT NULL,
 `archived` BOOLEAN NOT NULL DEFAULT FALSE,
 `task_id` INT NULL,
 `offline_sync_id` CHAR(36) NULL,
 UNIQUE KEY `inbox_offline_sync` (`user_id`, `offline_sync_id`),
 INDEX (`user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `reminder_log` (
 `id` INT AUTO_INCREMENT PRIMARY KEY,
 `reminder_key` VARCHAR(200) NOT NULL UNIQUE,
 `sent_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Creates one initial administrator only when no admin or matching email exists.
CREATE TABLE IF NOT EXISTS `companion_usage` (
 `scope` VARCHAR(100) PRIMARY KEY,
 `requests` INT UNSIGNED NOT NULL DEFAULT 0
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS `companion_report_feedback` (
 `report_id` CHAR(36) NOT NULL,
 `user_id` INT NOT NULL,
 `vote` ENUM('up','down') NOT NULL,
 PRIMARY KEY (`user_id`, `report_id`),
 FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Creates one initial administrator only when no admin or matching email exists.
-- npm run db:init creates the administrator from ADMIN_EMAIL and ADMIN_PASSWORD in .env.


CREATE TABLE IF NOT EXISTS `password_resets` (
 `token_hash` CHAR(64) PRIMARY KEY,
 `user_id` INT NOT NULL UNIQUE,
 `expires_at` DATETIME NOT NULL,
 FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS `oauth_states` (
 `state_hash` CHAR(64) PRIMARY KEY,
 `code_verifier` VARCHAR(128) NOT NULL,
 `nonce` VARCHAR(128) NOT NULL,
 `delete_session` CHAR(64) NULL,
 `device_hash` CHAR(64) NULL,
 `expires_at` DATETIME NOT NULL,
 INDEX (`expires_at`)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS `signup_verifications` (
 `token_hash` CHAR(64) PRIMARY KEY,
 `user_id` INT NOT NULL UNIQUE,
 `expires_at` DATETIME NOT NULL,
 FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS `signup_guard` (
 `id` BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 `kind` ENUM('ip','device') NOT NULL,
 `key_hash` CHAR(64) NOT NULL,
 `user_id` INT NULL,
 `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 INDEX `signup_guard_key` (`kind`,`key_hash`,`created_at`),
 INDEX `signup_guard_age` (`created_at`),
 FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS `signup_activity` (
 `bucket` DATETIME NOT NULL,
 `reason` ENUM('success','blocked','bot','device','ip','disposable','honeypot') NOT NULL,
 `attempts` INT UNSIGNED NOT NULL DEFAULT 0,
 `alerted` BOOLEAN NOT NULL DEFAULT FALSE,
 PRIMARY KEY (`bucket`,`reason`)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS `contact_messages` (
 `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 `name` VARCHAR(100) NOT NULL,
 `email` VARCHAR(254) NOT NULL,
 `topic` ENUM('help','project','other','bug','question','idea') NOT NULL,
 `message` VARCHAR(1000) NOT NULL,
 `handled` BOOLEAN NOT NULL DEFAULT FALSE,
 `user_id` INT NULL,
 `page` VARCHAR(20) NULL,
 `app_build` CHAR(10) NULL,
 `lang` CHAR(2) NULL,
 `reply` VARCHAR(1000) NULL,
 `replied_at` TIMESTAMP NULL,
 `received_at` TIMESTAMP NULL,
 CONSTRAINT contact_messages_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `alert_log` (
 `fingerprint` CHAR(64) PRIMARY KEY,
 `kind` VARCHAR(24) NOT NULL,
 `code` VARCHAR(80) NOT NULL,
 `route` VARCHAR(80) NOT NULL,
 `first_seen` DATETIME(3) NOT NULL,
 `last_seen` DATETIME(3) NOT NULL,
 `count` BIGINT UNSIGNED NOT NULL DEFAULT 0,
 `last_emailed_at` DATETIME(3) NULL,
 `last_logged_at` DATETIME(3) NULL,
 `recent` JSON NOT NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS `alert_activity` (
 `bucket` DATETIME NOT NULL,
 `kind` VARCHAR(24) NOT NULL,
 `count` BIGINT UNSIGNED NOT NULL,
 `last_seen` DATETIME(3) NOT NULL,
 PRIMARY KEY (`bucket`,`kind`)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS `mail_usage` (
 `day` DATE PRIMARY KEY,
 `sent` INT UNSIGNED NOT NULL DEFAULT 0,
 `failed` INT UNSIGNED NOT NULL DEFAULT 0,
 `consecutive_failures` INT UNSIGNED NOT NULL DEFAULT 0,
 `quota_full_until` DATETIME NULL,
 `last_error_code` VARCHAR(32) NULL,
 `last_error_at` DATETIME NULL,
 `normal_logged` BOOLEAN NOT NULL DEFAULT FALSE
) ENGINE=InnoDB;
