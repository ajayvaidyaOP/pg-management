ALTER TABLE app_users ADD COLUMN invite_token VARCHAR(64);
ALTER TABLE app_users ADD COLUMN invite_expires TIMESTAMP NULL;
CREATE INDEX idx_users_invite ON app_users(invite_token);
CREATE TABLE role_permissions (id BIGINT AUTO_INCREMENT PRIMARY KEY, business_id BIGINT NOT NULL, role VARCHAR(40) NOT NULL, module VARCHAR(60) NOT NULL, actions VARCHAR(120) NOT NULL, CONSTRAINT fk_role_permission_business FOREIGN KEY (business_id) REFERENCES businesses(id), CONSTRAINT uk_role_permission UNIQUE(business_id,role,module));
CREATE INDEX idx_role_permission_business_role ON role_permissions(business_id,role);
