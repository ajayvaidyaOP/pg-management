ALTER TABLE workspace_records ADD COLUMN ledger_id BIGINT NULL;
ALTER TABLE workspace_records ADD CONSTRAINT fk_record_ledger FOREIGN KEY (ledger_id) REFERENCES ledger_entries(id);
CREATE INDEX idx_records_ledger ON workspace_records(business_id,ledger_id);
