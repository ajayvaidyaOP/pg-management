ALTER TABLE subscriptions ADD COLUMN property_slots INT NOT NULL DEFAULT 1;
ALTER TABLE subscription_invoices ADD COLUMN quantity INT NOT NULL DEFAULT 1;
ALTER TABLE subscription_invoices ADD COLUMN kind VARCHAR(20) NOT NULL DEFAULT 'FULL';
UPDATE subscription_invoices SET kind='LEGACY';
UPDATE plans SET property_limit=1;
-- Existing non-archived properties are grandfathered for the current access period only.
-- Renewals and new property additions require explicit per-property subscriptions.
UPDATE subscriptions SET property_slots=(SELECT CASE WHEN COUNT(*)>0 THEN COUNT(*) ELSE 1 END FROM properties WHERE properties.business_id=subscriptions.business_id AND properties.status<>'Archived');

INSERT INTO platform_activities (business_id,type,note) SELECT business_id,'LEGACY_PROPERTY_SLOTS',CONCAT('Migration preserved ',property_slots,' existing non-archived properties for the current access period only. Future renewals and additions require explicit per-property subscriptions.') FROM subscriptions WHERE property_slots>1;
