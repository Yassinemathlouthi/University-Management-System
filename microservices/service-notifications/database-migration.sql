-- Service Notifications - Database Migration
-- Add table for notifications with SSE support

-- Table: notifications
CREATE TABLE IF NOT EXISTS notifications (
  id VARCHAR(36) PRIMARY KEY,
  user_id VARCHAR(36) NOT NULL,
  type VARCHAR(50) NOT NULL,
  title VARCHAR(255) NOT NULL,
  body TEXT NOT NULL,
  meta_json JSON,
  is_read BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  
  INDEX idx_user_id (user_id),
  INDEX idx_is_read (is_read),
  INDEX idx_created_at (created_at),
  INDEX idx_user_unread (user_id, is_read, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Insert sample notifications for testing
INSERT INTO notifications (id, user_id, type, title, body, is_read, created_at)
SELECT 
  UUID() as id,
  u.id as user_id,
  CASE 
    WHEN RAND() < 0.3 THEN 'absence'
    WHEN RAND() < 0.6 THEN 'schedule_change'
    WHEN RAND() < 0.8 THEN 'grade_posted'
    ELSE 'general'
  END as type,
  CASE 
    WHEN RAND() < 0.3 THEN 'Absence enregistrée'
    WHEN RAND() < 0.6 THEN 'Changement d\'emploi du temps'
    WHEN RAND() < 0.8 THEN 'Nouvelle note disponible'
    ELSE 'Information importante'
  END as title,
  CASE 
    WHEN RAND() < 0.3 THEN 'Votre absence du cours de Programmation Web a été enregistrée.'
    WHEN RAND() < 0.6 THEN 'Le cours de Base de Données du mercredi a été reporté.'
    WHEN RAND() < 0.8 THEN 'Votre note pour le DS1 de Mathématiques est disponible.'
    ELSE 'Merci de consulter vos messages pour plus d\'informations.'
  END as body,
  CASE WHEN RAND() < 0.5 THEN 1 ELSE 0 END as is_read,
  DATE_SUB(NOW(), INTERVAL FLOOR(RAND() * 7) DAY) as created_at
FROM users u
WHERE u.id IN (
  SELECT student_id FROM enrollments LIMIT 10
)
LIMIT 30
ON DUPLICATE KEY UPDATE id=id;

-- Add notifications for elimination warnings
INSERT INTO notifications (id, user_id, type, title, body, is_read, meta_json)
SELECT 
  UUID() as id,
  e.student_id as user_id,
  'elimination_warning' as type,
  'Attention: Risque d\'élimination' as title,
  CONCAT('Vous avez dépassé 30% d\'absences dans le cours ', c.name, '. Risque d\'élimination.') as body,
  0 as is_read,
  JSON_OBJECT('course_id', c.id, 'course_name', c.name, 'severity', 'warning') as meta_json
FROM enrollments e
JOIN courses c ON e.course_id = c.id
WHERE RAND() < 0.1
LIMIT 5
ON DUPLICATE KEY UPDATE id=id;

COMMIT;

SELECT '✅ Notifications table created and seeded successfully!' as Status;
SELECT COUNT(*) as total_notifications FROM notifications;

