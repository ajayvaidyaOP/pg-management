# KirayaBook — subscription-based PG management CRM

**Powered by Invincible Systems.**

KirayaBook is a multi-tenant Indian PG / hostel / co-living operating system. The React frontend and Java 21 Spring Boot backend are separate applications. The implementation now covers the connected owner workflow: **enquiry → follow-up → bed reservation → check-in → tenant history → payment/deposit → checkout**, plus subscription billing and platform administration.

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

Vite proxies `/api` to Spring Boot. Browser code uses relative `/api` URLs, not localhost. If the backend is unavailable, explicit demo mode provides an isolated browser-local workspace; changes are stored in localStorage and are not production records. The sign-in page displays both demo accounts and provides one-click credential fill and role entry:

| Role | Email | Password | What to try |
| --- | --- | --- | --- |
| Super admin | `admin@kirayabook.example` | `Admin@123456` | **Explore platform demo** opens subscribers, plan requests, invoices and plan management. Provision an owner or reset their password from Subscribers. |
| Subscriber / owner | `ajay@urbannest.in` | `Demo@12345` | **Explore demo workspace** opens Urban Nest Living: four sample properties, 240 beds and four Growth trial subscriptions. Explore property filters, CRM, check-in, rent and subscription management. |

Offline demo changes are stored in the browser; the owner sidebar links to the platform preview and the profile menu lets you switch between demo roles. **Subscribers** is a direct sidebar entry in the platform console and demo preview. No demo action collects money. In backend `dev` mode the same demo admin is seeded only when no explicit `APP_SUPER_ADMIN_EMAIL` is configured; production never seeds it. Public self-registration is disabled; super admins provision owner logins and reset their passwords from Subscribers. Provisioned demo owners can sign in with their chosen credentials in the same browser; each gets an empty, isolated workspace.

For a live frontend against a running backend, use `VITE_DEMO_MODE=false npm run dev`. Production builds default to demo disabled; do not set `VITE_DEMO_MODE=true` in production. Backend demo seeding is controlled separately by `APP_DEMO_ENABLED` (true only in the `dev` profile by default).

## Production / MySQL 8

```bash
cp backend/.env.example backend/.env
# Configure DB, APP_FRONTEND_URL, APP_ALLOWED_ORIGINS and provider credentials.
# Set SPRING_PROFILES_ACTIVE=prod, APP_DEMO_ENABLED=false, APP_COOKIE_SECURE=true.
cd backend
./gradlew bootJar
java -jar build/libs/kirayabook-backend-1.0.0.jar
```

`docker-compose.yml` provides MySQL 8.4, the backend and an Nginx frontend. Flyway owns the schema; Hibernate runs in validation mode. H2 in MySQL mode is used only for `dev` and `test`. The production frontend build does not enable demo mode. The default MySQL database and user are `kirayabook`; if you already have a `staywise` database/volume, preserve it and set `DB_URL`/`DB_USERNAME` (and `DB_NAME` for a fresh Docker volume) to the existing values rather than pointing to an empty database.

## Implemented business workflows

- **CRM:** enquiry capture with normalized duplicate-phone checks; drag-and-drop pipeline and list filters; property-aware owners, sources, priorities and lost reasons; activity history; follow-up scheduling, rescheduling, completion/cancellation, overdue/today queues and header reminders; funnel and team/source analytics.
- **Bookings and stays:** available-bed selection, pessimistic reservation locking, cancellation, enquiry conversion, check-in and checkout; linked tenant history and property-scoped access.
- **Tenant operations:** resident directory and search, linked complaints/agreements/documents/visitors, payment and deposit history, checkout deductions/refunds and bed release. Owners can add/edit rooms and arbitrary bed counts within each property’s plan bed limit, set room/individual bed rents, and manage availability without bypassing booking/check-in allocations.
- **Finance:** INR `BigDecimal` ledger; paid operating revenue excludes deposits and booking amounts; refunds/cancellations are excluded; receipt and invoice uniqueness; property/date-scoped reports and CSV exports (including ledger-only entries without duplicates); monthly recurring invoices with idempotent generation and downloadable PDF payment records. The owner dashboard, Rent & Payments and tenant profiles link to explicit rent approval after receipt; partial approvals require a reference. Automatic tenant email reminders run daily at 09:00 IST, respect billing day/lead time, skip paid periods and retry failures/queued messages once daily. Checked-out residents are reminded only for explicitly recorded outstanding dues. PDFs are not GST tax invoices.
- **Team and RBAC:** invitation tokens hashed at rest, seven-day expiry, acceptance/password setup, resend, deactivation/reactivation, property assignments and configurable module/action permissions.
- **Subscriptions:** 14-day trial; Starter ₹999, Growth ₹2,499, Business ₹4,999, Enterprise ₹9,999 monthly **per property**; annual pricing is also per property. One subscription allows one non-archived property. Starter/Growth/Business allow 50/250/1,000 beds **per property** respectively; Enterprise is unlimited. Staff limits are business-wide. Checkout quantity is explicit; add-ons on the same paid unexpired plan/cycle are prorated to the current expiry, while full renewals cover all existing subscriptions. Trial/active/past-due/expired/suspended states, a three-day grace period, manual verification and Razorpay checkout/webhook verification are supported.
- **Platform admin:** provision new clients and owner logins (email, temporary password, plan, cycle, property quantity and trial days), reset owner passwords and manage a responsive SaaS console with registered/paid/trial counts, active access, pending invoices and collected totals; subscriber search and status/plan/cycle filters; owner contact and usage; invoice/payment references and activity history; plan requests; plan prices/limits; manual invoice creation/verification; explicit property quantities and add-on/legacy invoice kinds; complimentary access, trial extensions and suspension/resumption. Paid subscribers are distinct businesses with at least one positive paid invoice; MRR/ARR use current paid active/grace subscriptions (annual normalized over 12 months) and exclude trials, pending invoices and complimentary access. Bootstrap a `SUPER_ADMIN` with `APP_SUPER_ADMIN_EMAIL` and `APP_SUPER_ADMIN_PASSWORD` (minimum 12 characters); use a new email because existing accounts are not elevated.
- **Subscriber dashboard:** Overview covers portfolio, beds, occupancy and revenue; Financials covers collections, dues, categorized expenses and net operating income; Operations covers arrivals/departures, complaint and maintenance queues, visitor activity, renewals and low inventory. Each tab has its own KPIs, drilldowns and CSV export.
- **Operational modules:** staff, complaints, maintenance, visitors, attendance, food, inventory, agreements and documents have record APIs and screens. Complaints support resolution notes, maintenance supports scheduling/completion, visitors support linked tenants and check-in/out, inventory supports minimum-stock alerts, agreements support dates and notice periods, and expenses support categories. Private PDF/JPG/PNG uploads are stored outside the web root and served only through authenticated, business/property-scoped download endpoints. The demo uses IndexedDB. E-signature, external automated notifications and advanced attendance/food workflows are not claimed complete.

## Provider configuration and boundaries

- Razorpay: `APP_RAZORPAY_KEY_ID`, `APP_RAZORPAY_KEY_SECRET`, `APP_RAZORPAY_WEBHOOK_SECRET`. The integration is for **SaaS subscription checkout**, not tenant rent collection. Live provider calls were not verified in this sandbox.
- SMTP: `APP_EMAIL_PROVIDER=smtp`, `APP_EMAIL_FROM`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD`, `SMTP_STARTTLS`. The UI reports SMTP acceptance, failure or not configured; it never claims inbox delivery. Configure `APP_AUTOMATION_ENABLED=true` for the production scheduler. The browser demo simulates reminders and records history without sending external messages.
- Identity documents: authenticated upload/download/delete with 10 MB limits, file-signature checks and private disk storage under `APP_STORAGE_PATH`; Docker mounts a persistent volume. Configure retention, access reviews and consent before collecting identity documents. S3-compatible storage is not implemented.
- WhatsApp Business API, e-signature and provider settlement reconciliation are not connected. CRM reminders are available in-app; enquiry details and rent rows can open WhatsApp manually, but logging activity does not send a message. Recurring invoices generate in-app records and PDFs; they do not send messages or collect rent through a gateway. Tenant rent reminders use SMTP, not WhatsApp.

## API

With the backend running: `http://localhost:8080/swagger-ui.html` and `/v3/api-docs`.

- Auth: `/api/auth/*`, including invitation acceptance. `POST /api/auth/register` returns 403; client accounts are provisioned by super admins.
- Workspace: `/api/properties`, `/api/rooms`, `/api/beds/{id}`, `/api/tenants`, `/api/dashboard`, `/api/records/{module}`, `/api/settings`, `/api/onboarding`, `/api/reports`, `/api/documents` (authenticated multipart upload/download/delete).
- Rent: `/api/rent/overview`, `/api/rent/reminders/settings`, `/api/rent/reminders/run`, `/api/rent/tenants/{tenantId}/approve`, `/api/payments/{id}/approve`.
- Invoices: `/api/invoices/recurring`, `/api/invoices/recurring/{id}`, `/api/invoices/recurring/run`, `/api/invoices/{id}/pdf`.
- CRM: `/api/crm/leads`, `/api/crm/leads/{id}/stage`, `/api/crm/overview`, `/api/crm/followups`, `/api/crm/followups/{id}`, `/api/crm/followups/{id}/complete`, `/api/crm/followups/{id}/cancel`, `/api/crm/bookings`, `/api/crm/tenants/{id}`, `/api/crm/payments`.
- Team: `/api/team`, `/api/team/invite`, `/api/team/{id}`, `/api/team/{id}/resend`, `/api/team/permissions`.
- Billing: `/api/subscription`, `/api/subscription/checkout`, `/api/subscription/verify`, `/api/webhooks/razorpay`, `/api/admin/*` (overview, businesses and subscriber detail, requests, invoices, plans, manual payment, trial extension and access controls); `POST /api/admin/subscribers` and `POST /api/admin/businesses/{id}/owner-password` are super-admin-only. Owner checkout accepts `plan`, `cycle` and optional `additional` (default 0); full checkout covers all current subscriptions.

## Verification

```bash
npm run build
npm test
cd frontend && npm run test:e2e
cd ../backend && ./gradlew test
```

Frontend production build and 45 unit tests pass; `npm audit` previously reported zero known vulnerabilities. Playwright covers 57 workflows, including distinct dashboard tabs and operational queues/forms, expense categories, scoped report CSVs, checked-in/reserved separation, private document upload/download/delete/persistence, recurring invoice idempotence/PDF, connected CRM and SaaS console, subscriber visibility, super-admin owner provisioning/password reset (including generated credentials, reload, duplicate email and owner-preview transitions), workspace isolation, quantity checkout and quotas, large rooms/bed rents and explicit rent approval/reminders. Backend tests are provided for tenant isolation, RBAC/entitlement, CRM workflow, bed allocation, financial rules, Razorpay signatures, platform reporting/access/payment history, subscriber provisioning/passwords and property quotas/proration/legacy invoices, reports, private documents, recurring invoices, rent/room workflows and operational record validation/dashboard scoping. Full Gradle compilation/tests could not run in this sandbox because the Gradle distribution download failed TLS; Java 21 PDF/financial/rent/room/property-subscription smoke checks and syntax scans pass, but they are not substitutes for Spring/MySQL integration tests.

See `docs/architecture.md` and `docs/production-checklist.md` before selling or deploying this to customers.
