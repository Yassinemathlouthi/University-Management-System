-- Schedule Proposals (minimal, syntax-safe)
-- Run on 'university' database in phpMyAdmin

-- This script only creates the proposals table.
-- We do NOT alter existing columns or add indexes here to avoid compatibility issues.

CREATE TABLE IF NOT EXISTS `schedule_proposals` (
  `id` VARCHAR(36) PRIMARY KEY,
  `department_id` VARCHAR(36) NOT NULL,
  `teacher_id` VARCHAR(36) NOT NULL,
  `payload` JSON NOT NULL,
  `status` ENUM('pending','approved','rejected') NOT NULL DEFAULT 'pending',
  `reviewer_id` VARCHAR(36) NULL,
  `review_comment` TEXT NULL,
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  `decided_at` DATETIME NULL,
  INDEX `idx_department_status` (`department_id`, `status`),
  INDEX `idx_teacher` (`teacher_id`),
  INDEX `idx_created` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

