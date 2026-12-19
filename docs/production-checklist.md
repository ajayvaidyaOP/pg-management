# Production checklist

## Before selling to customers

- Run `./gradlew test` and `./gradlew bootJar` with Java 21 JDK and Gradle/Maven network access; this sandbox could not download the Gradle distribution due to TLS.
- Run Flyway migrations against MySQL 8 and verify Hibernate schema validation, foreign keys and unique constraints. V13 preserves existing non-archived properties for the current access period and marks old invoices LEGACY; validate existing data before rollout and communicate future full-quantity renewals.
- Run concurrent booking tests against MySQL; verify pessimistic locks, duplicate phone checks and payment reference uniqueness under contention.
- Set `APP_DEMO_ENABLED=false` and `VITE_DEMO_MODE=false`; remove demo credentials from any public deployment.
- Configure HTTPS, `APP_COOKIE_SECURE=true`, exact `APP_FRONTEND_URL` and `APP_ALLOWED_ORIGINS`; put the app behind a trusted reverse proxy.
- Configure the platform super-admin email and a strong password of at least 12 characters; use a new email (existing accounts are not elevated), rotate credentials and restrict admin access. Verify owner/staff cannot call `/api/admin/*`; public registration returns 403; only a super admin can provision owner credentials or reset passwords. Check multi-property quota enforcement and isolation across owner workspaces.
- Configure Razorpay test credentials and webhook secret; verify order creation, captured-payment checks, signature failures and idempotent webhook retries before live keys. Verify quantity totals, proration to existing expiry, full renewals and rejection of stale/legacy multi-property invoices.
- Configure SMTP and verify invitation/reset/verification and tenant rent reminder delivery in a staging account; never label a message as delivered without provider confirmation. Verify the 09:00 IST scheduler, duplicate prevention, failure retry and the no-SMTP queued state.
- Private authenticated document storage is implemented; add retention/consent controls, encryption-at-rest policy, backups and access reviews before accepting identity documents.
- Add operational monitoring, backups, restore drills, rate limiting and security review appropriate for resident PII.

## Current boundaries

- CRM, booking/check-in/checkout, team invitations and the SaaS subscriber/billing console are implemented in frontend and backend code; backend execution remains unverified here. Frontend demo data and simulated payments are explicitly labelled and are not production records.
- Razorpay integration is for SaaS subscriptions. Tenant rent collection is a manual ledger workflow, not a gateway settlement integration.
- Invoice records/CSV, monthly recurring schedules and downloadable PDF payment records are implemented; PDFs are not GST tax invoices. E-signature is not connected.
- CRM reminders are available in-app (overdue/today queues and header alerts). WhatsApp Business API is not connected; CRM and rent rows offer manual WhatsApp links and logging an activity does not send an external message. Tenant rent email automation is implemented (09:00 IST, configurable billing day/lead time, deduplicated per tenant/due date); SMTP is required for real delivery and demo mode only simulates it. Recurring generation runs daily at 02:00 IST when `APP_AUTOMATION_ENABLED=true`; it does not send messages.
- The frontend demo is explicitly enabled only in development mode and is not production data. Private demo files use IndexedDB; production files use `APP_STORAGE_PATH` and a persistent Docker volume.
- Reports honor selected property/date; checked-in views exclude Reserved/Cancelled tenants. Subscriber Overview/Financials/Operations are distinct and operational forms/queues and expense categories are covered. Frontend build, 45 unit tests and 57 browser tests pass; full Spring/MySQL tests remain unverified because Gradle download failed TLS.
