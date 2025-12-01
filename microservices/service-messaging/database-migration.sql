-- Service Messaging - Database Migration
-- Add tables for internal messaging system

-- Table: message_threads
CREATE TABLE IF NOT EXISTS message_threads (
  id VARCHAR(36) PRIMARY KEY,
  subject VARCHAR(255) NOT NULL,
  created_by VARCHAR(36) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  
  FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE CASCADE,
  
  INDEX idx_created_by (created_by),
  INDEX idx_created_at (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Table: message_participants
CREATE TABLE IF NOT EXISTS message_participants (
  thread_id VARCHAR(36) NOT NULL,
  user_id VARCHAR(36) NOT NULL,
  joined_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  
  PRIMARY KEY (thread_id, user_id),
  FOREIGN KEY (thread_id) REFERENCES message_threads(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  
  INDEX idx_user_id (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Table: messages
CREATE TABLE IF NOT EXISTS messages (
  id VARCHAR(36) PRIMARY KEY,
  thread_id VARCHAR(36) NOT NULL,
  sender_id VARCHAR(36) NOT NULL,
  body TEXT NOT NULL,
  is_read BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  
  FOREIGN KEY (thread_id) REFERENCES message_threads(id) ON DELETE CASCADE,
  FOREIGN KEY (sender_id) REFERENCES users(id) ON DELETE CASCADE,
  
  INDEX idx_thread_id (thread_id),
  INDEX idx_sender_id (sender_id),
  INDEX idx_is_read (is_read),
  INDEX idx_created_at (created_at),
  INDEX idx_thread_created (thread_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Insert sample message threads for testing
-- Get teacher and student IDs for sample data
SET @teacher_id = (SELECT id FROM users WHERE email = 'enseignant@iset.tn' LIMIT 1);
SET @student_id = (SELECT id FROM users WHERE email = 'etudiant@iset.tn' LIMIT 1);
SET @admin_id = (SELECT id FROM users WHERE email = 'admin@gmail.com' LIMIT 1);

-- Create sample threads
INSERT INTO message_threads (id, subject, created_by) VALUES
(UUID(), 'Question sur le TP de Programmation Web', @student_id),
(UUID(), 'Demande d\'absence justifiée', @student_id),
(UUID(), 'Information administrative importante', @admin_id)
ON DUPLICATE KEY UPDATE id=id;

-- Add participants to threads
INSERT INTO message_participants (thread_id, user_id)
SELECT t.id, @teacher_id FROM message_threads t WHERE t.subject = 'Question sur le TP de Programmation Web'
UNION
SELECT t.id, @student_id FROM message_threads t WHERE t.subject = 'Question sur le TP de Programmation Web'
UNION
SELECT t.id, @admin_id FROM message_threads t WHERE t.subject = 'Demande d\'absence justifiée'
UNION
SELECT t.id, @student_id FROM message_threads t WHERE t.subject = 'Demande d\'absence justifiée'
UNION
SELECT t.id, @admin_id FROM message_threads t WHERE t.subject = 'Information administrative importante'
UNION
SELECT t.id, @student_id FROM message_threads t WHERE t.subject = 'Information administrative importante'
ON DUPLICATE KEY UPDATE thread_id=thread_id;

-- Insert sample messages
INSERT INTO messages (id, thread_id, sender_id, body, is_read)
SELECT 
  UUID(),
  t.id,
  @student_id,
  'Bonjour, j\'ai une question concernant l\'exercice 3 du TP. Pourriez-vous m\'expliquer la différence entre let et const?',
  0
FROM message_threads t WHERE t.subject = 'Question sur le TP de Programmation Web'
UNION
SELECT 
  UUID(),
  t.id,
  @teacher_id,
  'Bonjour, bien sûr! "let" permet de déclarer une variable réassignable, tandis que "const" crée une constante qui ne peut pas être réassignée.',
  1
FROM message_threads t WHERE t.subject = 'Question sur le TP de Programmation Web'
UNION
SELECT 
  UUID(),
  t.id,
  @student_id,
  'Bonjour, je souhaite justifier mon absence du 15 octobre pour raison médicale. Certificat médical joint.',
  0
FROM message_threads t WHERE t.subject = 'Demande d\'absence justifiée'
UNION
SELECT 
  UUID(),
  t.id,
  @admin_id,
  'Les examens du semestre auront lieu du 20 au 25 novembre. Consultez votre emploi du temps pour les horaires.',
  0
FROM message_threads t WHERE t.subject = 'Information administrative importante'
ON DUPLICATE KEY UPDATE id=id;

COMMIT;

SELECT '✅ Messaging tables created and seeded successfully!' as Status;
SELECT COUNT(*) as total_threads FROM message_threads;
SELECT COUNT(*) as total_messages FROM messages;

