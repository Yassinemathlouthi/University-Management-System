-- Master Admissions Tables (compatibility-safe)
-- Run in phpMyAdmin on 'university' DB

-- Table: master_rules
CREATE TABLE IF NOT EXISTS master_rules (
  id VARCHAR(36) PRIMARY KEY,
  department_id VARCHAR(36) NOT NULL,
  min_gpa DECIMAL(4,2) NOT NULL DEFAULT 10.00,
  prerequisites JSON NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  -- Avoid FK for compatibility; add index instead
  INDEX idx_rules_department (department_id),
  UNIQUE KEY unique_dept_rule (department_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Table: master_quotas
CREATE TABLE IF NOT EXISTS master_quotas (
  id VARCHAR(36) PRIMARY KEY,
  department_id VARCHAR(36) NOT NULL,
  year INT NOT NULL,
  total INT NOT NULL DEFAULT 30,
  reserved INT NOT NULL DEFAULT 0,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_quota_department (department_id),
  INDEX idx_quota_year (year),
  UNIQUE KEY unique_dept_year_quota (department_id, year)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Table: master_applications
CREATE TABLE IF NOT EXISTS master_applications (
  id VARCHAR(36) PRIMARY KEY,
  student_id VARCHAR(36) NOT NULL,
  department_id VARCHAR(36) NOT NULL,
  year INT NOT NULL,
  round INT NOT NULL DEFAULT 1,
  gpa DECIMAL(4,2) NOT NULL,
  motivation TEXT NOT NULL,
  dossier_url VARCHAR(255) NULL,
  status ENUM('submitted','under_review','accepted','waitlisted','denied') NOT NULL DEFAULT 'submitted',
  decided_by VARCHAR(36) NULL,
  decided_at DATETIME NULL,
  decision_comment TEXT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_student (student_id),
  INDEX idx_department (department_id),
  INDEX idx_status (status),
  INDEX idx_year_round (year, round),
  INDEX idx_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Optional seed (commented). Un-comment after verifying department codes exist
-- INSERT INTO master_rules (id, department_id, min_gpa, prerequisites) VALUES
-- (UUID(), (SELECT id FROM departements WHERE code = 'TI' LIMIT 1), 12.00, NULL),
-- (UUID(), (SELECT id FROM departements WHERE code = 'GC' LIMIT 1), 11.50, NULL),
-- (UUID(), (SELECT id FROM departements WHERE code = 'ELEC' LIMIT 1), 12.00, NULL),
-- (UUID(), (SELECT id FROM departements WHERE code = 'MECA' LIMIT 1), 11.50, NULL);

-- INSERT INTO master_quotas (id, department_id, year, total, reserved) VALUES
-- (UUID(), (SELECT id FROM departements WHERE code = 'TI' LIMIT 1), YEAR(NOW()), 30, 0),
-- (UUID(), (SELECT id FROM departements WHERE code = 'GC' LIMIT 1), YEAR(NOW()), 25, 0),
-- (UUID(), (SELECT id FROM departements WHERE code = 'ELEC' LIMIT 1), YEAR(NOW()), 28, 0),
-- (UUID(), (SELECT id FROM departements WHERE code = 'MECA' LIMIT 1), YEAR(NOW()), 25, 0);

