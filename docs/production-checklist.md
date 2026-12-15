# Production checklist

## Before selling to customers

- Run `./gradlew test` and `./gradlew bootJar` with Java 21 JDK and Gradle/Maven network access; this sandbox could not download the Gradle distribution due to TLS.
- Run Flyway migrations against MySQL 8 and verify Hibernate schema validation, foreign keys and unique constraints.
- Run concurrent booking tests against MySQL; verify pessimistic locks, duplicate phone checks and payment reference uniqueness under contention.
- Set `APP_DEMO_ENABLED=false` and `VITE_DEMO_MODE=false`; remove demo credentials from any public deployment.
- Configure HTTPS, `APP_COOKIE_SECURE=true`, exact `APP_FRONTEND_URL` and `APP_ALLOWED_ORIGINS`; put the app behind a trusted reverse proxy.
- Configure the platform super-admin email and a strong password of at least 12 characters; use a new email (existing accounts are not elevated), rotate credentials and restrict admin access. Verify owner/staff cannot call `/api/admin/*`.
- Configure Razorpay test credentials and webhook secret; verify order creation, captured-payment checks, signature failures and idempotent webhook retries before live keys.
- Configure SMTP and verify invitation/reset/verification delivery in a staging account; never label a message as delivered without provider confirmation.
- Add private authenticated document storage and retention/consent controls before accepting identity documents.
- Add operational monitoring, backups, restore drills, rate limiting and security review appropriate for resident PII.

## Current boundaries

- CRM, booking/check-in/checkout, team invitations and the SaaS subscriber/billing console are implemented in frontend and backend code; backend execution remains unverified here. Frontend demo data and simulated payments are explicitly labelled and are not production records.
- Razorpay integration is for SaaS subscriptions. Tenant rent collection is a manual ledger workflow, not a gateway settlement integration.
- Invoices are record/CSV workflows; recurring invoices, PDF generation and e-signature are not complete.
- CRM reminders are available in-app (overdue/today queues and header alerts). WhatsApp messaging and external automated reminders are not connected; logging an activity does not send an external message.
- The frontend demo is explicitly enabled only in development mode and is not production data.
