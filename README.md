# Staywise — subscription-based PG management CRM

Staywise is a multi-tenant Indian PG / hostel / co-living operating system. The React frontend and Java 21 Spring Boot backend are separate applications. The implementation now covers the connected owner workflow: **enquiry → follow-up → bed reservation → check-in → tenant history → payment/deposit → checkout**, plus subscription billing and platform administration.

## Run locally

```bash
# Frontend demo preview (explicitly enabled in frontend/.env.development)
npm install
npm run dev
# http://localhost:5173

# Backend development profile (Java 21 + Gradle Wrapper)
cd backend
SPRING_PROFILES_ACTIVE=dev ./gradlew bootRun
# http://localhost:8080
```

Vite proxies `/api` to Spring Boot. Browser code uses relative `/api` URLs, not localhost. If the backend is unavailable, explicit demo mode provides an isolated browser-local workspace; changes are stored in localStorage and are not production records. The demo workspace account is `ajay@urbannest.in` / `Demo@12345`. The sign-in page also offers **Explore platform demo**; in offline demo mode it opens a separate super-admin console with sample subscribers, invoices and activity. The owner demo sidebar also links to the platform preview. No demo action collects money.

For a live frontend against a running backend, use `VITE_DEMO_MODE=false npm run dev`. Production builds default to demo disabled; do not set `VITE_DEMO_MODE=true` in production. Backend demo seeding is controlled separately by `APP_DEMO_ENABLED` (true only in the `dev` profile by default).

## Production / MySQL 8

```bash
cp backend/.env.example backend/.env
# Configure DB, APP_FRONTEND_URL, APP_ALLOWED_ORIGINS and provider credentials.
# Set SPRING_PROFILES_ACTIVE=prod, APP_DEMO_ENABLED=false, APP_COOKIE_SECURE=true.
cd backend
./gradlew bootJar
java -jar build/libs/staywise-backend-1.0.0.jar
```

`docker-compose.yml` provides MySQL 8.4, the backend and an Nginx frontend. Flyway owns the schema; Hibernate runs in validation mode. H2 in MySQL mode is used only for `dev` and `test`. The production frontend build does not enable demo mode.

## Implemented business workflows

- **CRM:** enquiry capture with normalized duplicate-phone checks; drag-and-drop pipeline and list filters; property-aware owners, sources, priorities and lost reasons; activity history; follow-up scheduling, rescheduling, completion/cancellation, overdue/today queues and header reminders; funnel and team/source analytics.
- **Bookings and stays:** available-bed selection, pessimistic reservation locking, cancellation, enquiry conversion, check-in and checkout; linked tenant history and property-scoped access.
- **Tenant operations:** resident directory and search, linked complaints/agreements/documents/visitors, payment and deposit history, checkout deductions/refunds and bed release.
- **Finance:** INR `BigDecimal` ledger; paid operating revenue excludes deposits and booking amounts; refunds/cancellations are excluded; receipt and invoice uniqueness; expense tracking and CSV exports. Invoices are records, not a full recurring/PDF invoicing system.
- **Team and RBAC:** invitation tokens hashed at rest, seven-day expiry, acceptance/password setup, resend, deactivation/reactivation, property assignments and configurable module/action permissions.
- **Subscriptions:** 14-day trial; Starter ₹999, Growth ₹2,499, Business ₹4,999, Enterprise ₹9,999 monthly; annual pricing; property/bed/staff limits; trial/active/past-due/expired/suspended states; three-day grace; manual invoice verification and Razorpay checkout/webhook verification.
- **Platform admin:** a responsive SaaS console with registered/paid/trial counts, active access, pending invoices and collected totals; subscriber search and status/plan/cycle filters; owner contact and usage; invoice/payment references and activity history; plan requests; plan prices/limits; manual invoice creation/verification; complimentary access, trial extensions and suspension/resumption. Paid subscribers are distinct businesses with at least one positive paid invoice; MRR/ARR use current paid active/grace subscriptions (annual normalized over 12 months) and exclude trials, pending invoices and complimentary access. Bootstrap a `SUPER_ADMIN` with `APP_SUPER_ADMIN_EMAIL` and `APP_SUPER_ADMIN_PASSWORD` (minimum 12 characters); use a new email because existing accounts are not elevated.
- **Operational modules:** staff, complaints, maintenance, visitors, attendance, food, inventory, agreements and documents have record APIs and screens. Private document storage, signing, automated notifications and advanced attendance/food workflows are not claimed complete.

## Provider configuration and boundaries

- Razorpay: `APP_RAZORPAY_KEY_ID`, `APP_RAZORPAY_KEY_SECRET`, `APP_RAZORPAY_WEBHOOK_SECRET`. The integration is for **SaaS subscription checkout**, not tenant rent collection. Live provider calls were not verified in this sandbox.
- SMTP: `APP_EMAIL_PROVIDER=smtp`, `APP_EMAIL_FROM`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD`, `SMTP_STARTTLS`. The UI reports SMTP acceptance, failure or not configured; it never claims inbox delivery.
- Identity documents: no public document URLs are exposed. `APP_STORAGE_PATH` is reserved for private storage; authenticated upload/download and S3-compatible storage are still to be completed.
- WhatsApp messaging, external automated reminders, PDF/e-signature, recurring invoices and provider settlement reconciliation are not production-complete. CRM reminders are available in-app; logging WhatsApp activity does not send a message.

## API

With the backend running: `http://localhost:8080/swagger-ui.html` and `/v3/api-docs`.

- Auth: `/api/auth/*`, including invitation acceptance.
- Workspace: `/api/properties`, `/api/rooms`, `/api/beds/{id}`, `/api/tenants`, `/api/dashboard`, `/api/records/{module}`, `/api/settings`, `/api/onboarding`.
- CRM: `/api/crm/leads`, `/api/crm/leads/{id}/stage`, `/api/crm/overview`, `/api/crm/followups`, `/api/crm/followups/{id}`, `/api/crm/followups/{id}/complete`, `/api/crm/followups/{id}/cancel`, `/api/crm/bookings`, `/api/crm/tenants/{id}`, `/api/crm/payments`.
- Team: `/api/team`, `/api/team/invite`, `/api/team/{id}`, `/api/team/{id}/resend`, `/api/team/permissions`.
- Billing: `/api/subscription`, `/api/subscription/checkout`, `/api/subscription/verify`, `/api/webhooks/razorpay`, `/api/admin/*` (overview, businesses and subscriber detail, requests, invoices, plans, manual payment, trial extension and access controls).

## Verification

```bash
npm run build
npm test
cd frontend && npm run test:e2e
cd ../backend && ./gradlew test
```

Frontend production build and 15 unit tests pass. Playwright covers 29 workflows, including the connected CRM and the SaaS console: paid/trial/pending reporting, filters, subscriber billing/activity, manual payment verification, trial extension and suspension/resumption, review-only plan requests, manual invoices, explicit platform demo entry and mobile overflow. Backend tests are provided for tenant isolation, RBAC/entitlement, CRM workflow, bed allocation, financial rules, Razorpay signatures and platform reporting/access/payment history; backend compilation/tests could not run in this sandbox because the Java 21 runtime lacks `javac` and Gradle distribution download failed TLS. Java syntax is scanned separately and is not a substitute for compilation/testing.

See `docs/architecture.md` and `docs/production-checklist.md` before selling or deploying this to customers.
