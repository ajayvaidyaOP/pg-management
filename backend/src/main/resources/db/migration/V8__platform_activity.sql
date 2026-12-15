ALTER TABLE subscriptions ADD COLUMN previous_status VARCHAR(30) NULL;
ALTER TABLE subscriptions ADD COLUMN billing_mode VARCHAR(20) NOT NULL DEFAULT 'UNKNOWN';
ALTER TABLE subscription_invoices ADD CONSTRAINT uk_subscription_reference UNIQUE(reference);
CREATE TABLE platform_activities (id BIGINT AUTO_INCREMENT PRIMARY KEY, business_id BIGINT NOT NULL, actor_id BIGINT NULL, type VARCHAR(40) NOT NULL, note VARCHAR(1500) NOT NULL, created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT fk_platform_activity_business FOREIGN KEY (business_id) REFERENCES businesses(id), CONSTRAINT fk_platform_activity_actor FOREIGN KEY (actor_id) REFERENCES app_users(id));
CREATE INDEX idx_platform_activity_business ON platform_activities(business_id,created_at);
