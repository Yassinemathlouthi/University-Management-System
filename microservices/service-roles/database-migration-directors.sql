-- Department Directors table (compatibility-safe)
-- This version avoids strict FK/unique constraints to work on diverse MySQL/MariaDB setups

CREATE TABLE IF NOT EXISTS department_directors (
  id VARCHAR(36) PRIMARY KEY,
  user_id VARCHAR(36) NOT NULL,
  department_id VARCHAR(36) NOT NULL,
  starts_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ends_at DATETIME NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  -- Note: We intentionally avoid FOREIGN KEY constraints for broad compatibility
  -- Add indexes for performance
  INDEX idx_user_id (user_id),
  INDEX idx_department_id (department_id),
  INDEX idx_active (ends_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Optional: enforce a single active assignment per (user, department) at application level
-- The backend ensures no duplicate active directors are created.

