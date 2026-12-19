ALTER TABLE beds ADD COLUMN rent DECIMAL(14,2) NULL;
ALTER TABLE businesses ADD COLUMN rent_reminders_enabled BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE businesses ADD COLUMN rent_reminder_day INT NOT NULL DEFAULT 1;
ALTER TABLE businesses ADD COLUMN rent_reminder_days_before INT NOT NULL DEFAULT 0;
ALTER TABLE ledger_entries ADD COLUMN due_date DATE NULL;
ALTER TABLE workspace_records ADD COLUMN due_date DATE NULL;
CREATE TABLE rent_reminders (id BIGINT AUTO_INCREMENT PRIMARY KEY, business_id BIGINT NOT NULL, property_id BIGINT NULL, tenant_id BIGINT NOT NULL, due_date DATE NOT NULL, recipient VARCHAR(180), amount DECIMAL(14,2) NOT NULL, status VARCHAR(20) NOT NULL DEFAULT 'PENDING', attempts INT NOT NULL DEFAULT 0, message VARCHAR(2000), last_attempt_at TIMESTAMP NULL, sent_at TIMESTAMP NULL, created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT fk_rent_reminder_business FOREIGN KEY (business_id) REFERENCES businesses(id), CONSTRAINT fk_rent_reminder_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(id), CONSTRAINT fk_rent_reminder_property FOREIGN KEY (property_id) REFERENCES properties(id), CONSTRAINT uk_rent_reminder_due UNIQUE(business_id,tenant_id,due_date));
CREATE INDEX idx_rent_reminder_business ON rent_reminders(business_id,created_at);
CREATE INDEX idx_rent_reminder_property ON rent_reminders(business_id,property_id,due_date);
