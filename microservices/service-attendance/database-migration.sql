-- Service Attendance - Database Migration
-- Add tables for attendance tracking and absence excuses

-- Table: attendance
CREATE TABLE IF NOT EXISTS attendance (
  id VARCHAR(36) PRIMARY KEY,
  enrollment_id VARCHAR(36) NOT NULL,
  schedule_id VARCHAR(36),
  date DATE NOT NULL,
  status ENUM('present', 'absent', 'excused') NOT NULL DEFAULT 'present',
  recorded_by VARCHAR(36),
  recorded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  
  FOREIGN KEY (enrollment_id) REFERENCES enrollments(id) ON DELETE CASCADE,
  FOREIGN KEY (schedule_id) REFERENCES schedules(id) ON DELETE SET NULL,
  FOREIGN KEY (recorded_by) REFERENCES users(id) ON DELETE SET NULL,
  
  INDEX idx_enrollment_date (enrollment_id, date),
  INDEX idx_date (date),
  INDEX idx_status (status),
  UNIQUE KEY unique_enrollment_date (enrollment_id, date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Table: absence_excuses
CREATE TABLE IF NOT EXISTS absence_excuses (
  id VARCHAR(36) PRIMARY KEY,
  attendance_id VARCHAR(36) NOT NULL,
  student_id VARCHAR(36) NOT NULL,
  reason TEXT NOT NULL,
  attachment_url VARCHAR(512),
  status ENUM('pending', 'approved', 'rejected') NOT NULL DEFAULT 'pending',
  reviewed_by VARCHAR(36),
  reviewed_at TIMESTAMP NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  
  FOREIGN KEY (attendance_id) REFERENCES attendance(id) ON DELETE CASCADE,
  FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (reviewed_by) REFERENCES users(id) ON DELETE SET NULL,
  
  INDEX idx_student (student_id),
  INDEX idx_status (status),
  INDEX idx_attendance (attendance_id),
  UNIQUE KEY unique_attendance_excuse (attendance_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Insert sample attendance data for testing
INSERT INTO attendance (id, enrollment_id, schedule_id, date, status, recorded_by) 
SELECT 
  UUID() as id,
  e.id as enrollment_id,
  s.id as schedule_id,
  DATE_SUB(CURDATE(), INTERVAL (FLOOR(RAND() * 30)) DAY) as date,
  CASE 
    WHEN RAND() < 0.8 THEN 'present'
    WHEN RAND() < 0.9 THEN 'excused'
    ELSE 'absent'
  END as status,
  c.teacher_id as recorded_by
FROM enrollments e
JOIN courses c ON e.course_id = c.id
LEFT JOIN schedules s ON s.course_id = c.id
WHERE e.status = 'active'
LIMIT 100
ON DUPLICATE KEY UPDATE id=id;

-- Insert sample absence excuses
INSERT INTO absence_excuses (id, attendance_id, student_id, reason, status)
SELECT 
  UUID() as id,
  a.id as attendance_id,
  e.student_id,
  'Raison médicale - Certificat médical fourni' as reason,
  CASE 
    WHEN RAND() < 0.7 THEN 'approved'
    WHEN RAND() < 0.9 THEN 'pending'
    ELSE 'rejected'
  END as status
FROM attendance a
JOIN enrollments e ON a.enrollment_id = e.id
WHERE a.status = 'absent'
AND RAND() < 0.3
LIMIT 20
ON DUPLICATE KEY UPDATE id=id;

COMMIT;

SELECT '✅ Attendance tables created and seeded successfully!' as Status;

