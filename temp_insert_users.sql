-- Insert users with correct bcrypt password hashes
-- Password for all users: changeme123

INSERT INTO users (user_id, username, email, password_hash, role, must_change_password, is_active) VALUES
('user:tharsan', 'Tharsan', 'tharsan@example.com', '$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy', 'admin', TRUE, TRUE),
('user:admin', 'admin', 'admin@example.com', '$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy', 'admin', TRUE, TRUE),
('user:sarah', 'Sarah', 'Sarah@example.com', '$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy', 'viewer', TRUE, TRUE),
('user:john', 'John', 'John@example.com', '$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy', 'viewer', TRUE, TRUE);
