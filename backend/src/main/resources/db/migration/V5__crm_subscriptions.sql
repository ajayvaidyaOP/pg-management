ALTER TABLE beds ADD COLUMN reservation_id BIGINT NULL;
ALTER TABLE beds ADD CONSTRAINT fk_bed_reservation FOREIGN KEY (reservation_id) REFERENCES workspace_records(id);
ALTER TABLE workspace_records ADD COLUMN tenant_id BIGINT NULL;
ALTER TABLE workspace_records ADD COLUMN lead_id BIGINT NULL;
ALTER TABLE workspace_records ADD COLUMN bed_id BIGINT NULL;
ALTER TABLE workspace_records ADD COLUMN assigned_user_id BIGINT NULL;
ALTER TABLE workspace_records ADD COLUMN source VARCHAR(60);
ALTER TABLE workspace_records ADD COLUMN lost_reason VARCHAR(500);
ALTER TABLE workspace_records ADD COLUMN phone_normalized VARCHAR(20);
ALTER TABLE workspace_records ADD CONSTRAINT fk_record_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(id);
ALTER TABLE workspace_records ADD CONSTRAINT fk_record_lead FOREIGN KEY (lead_id) REFERENCES workspace_records(id);
ALTER TABLE workspace_records ADD CONSTRAINT fk_record_bed FOREIGN KEY (bed_id) REFERENCES beds(id);
ALTER TABLE workspace_records ADD CONSTRAINT fk_record_assignee FOREIGN KEY (assigned_user_id) REFERENCES app_users(id);
CREATE INDEX idx_records_lead ON workspace_records(business_id,lead_id);
CREATE INDEX idx_records_tenant ON workspace_records(business_id,tenant_id);
CREATE INDEX idx_records_phone ON workspace_records(business_id,module,phone_normalized);

CREATE TABLE crm_activities (id BIGINT AUTO_INCREMENT PRIMARY KEY, business_id BIGINT NOT NULL, lead_id BIGINT NULL, tenant_id BIGINT NULL, actor_id BIGINT NULL, type VARCHAR(40) NOT NULL, note VARCHAR(2000) NOT NULL, created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT fk_activity_business FOREIGN KEY (business_id) REFERENCES businesses(id), CONSTRAINT fk_activity_lead FOREIGN KEY (lead_id) REFERENCES workspace_records(id), CONSTRAINT fk_activity_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(id), CONSTRAINT fk_activity_actor FOREIGN KEY (actor_id) REFERENCES app_users(id));
CREATE INDEX idx_crm_activity_lead ON crm_activities(business_id,lead_id,created_at);
CREATE INDEX idx_crm_activity_tenant ON crm_activities(business_id,tenant_id,created_at);
CREATE TABLE crm_followups (id BIGINT AUTO_INCREMENT PRIMARY KEY, business_id BIGINT NOT NULL, lead_id BIGINT NOT NULL, assigned_user_id BIGINT NULL, due_at TIMESTAMP NOT NULL, status VARCHAR(20) NOT NULL DEFAULT 'OPEN', note VARCHAR(1000), created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP, completed_at TIMESTAMP NULL, CONSTRAINT fk_followup_business FOREIGN KEY (business_id) REFERENCES businesses(id), CONSTRAINT fk_followup_lead FOREIGN KEY (lead_id) REFERENCES workspace_records(id), CONSTRAINT fk_followup_assignee FOREIGN KEY (assigned_user_id) REFERENCES app_users(id));
CREATE INDEX idx_crm_followup_due ON crm_followups(business_id,status,due_at);
CREATE INDEX idx_crm_followup_lead ON crm_followups(business_id,lead_id,status);

ALTER TABLE subscriptions ADD COLUMN trial_ends TIMESTAMP NULL;
ALTER TABLE subscriptions ADD COLUMN updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP;
CREATE TABLE subscription_invoices (id BIGINT AUTO_INCREMENT PRIMARY KEY, business_id BIGINT NOT NULL, plan VARCHAR(30) NOT NULL, cycle VARCHAR(20) NOT NULL, amount DECIMAL(14,2) NOT NULL, currency VARCHAR(3) NOT NULL DEFAULT 'INR', status VARCHAR(20) NOT NULL DEFAULT 'PENDING', provider VARCHAR(30) NOT NULL DEFAULT 'MANUAL', provider_order_id VARCHAR(120), provider_payment_id VARCHAR(120), reference VARCHAR(120), notes VARCHAR(1000), created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP, paid_at TIMESTAMP NULL, CONSTRAINT fk_subscription_invoice_business FOREIGN KEY (business_id) REFERENCES businesses(id), CONSTRAINT uk_subscription_order UNIQUE(provider_order_id), CONSTRAINT uk_subscription_payment UNIQUE(provider_payment_id));
CREATE INDEX idx_subscription_invoice_business ON subscription_invoices(business_id,created_at);
CREATE INDEX idx_subscription_invoice_status ON subscription_invoices(status,created_at);

UPDATE plans SET modules='["properties","rooms","tenants","enquiries","bookings","check-in-out","payments","deposits","reports"]' WHERE name='Starter';
