# KirayaBook architecture

Powered by Invincible Systems.

## Boundaries

The React/Vite/TypeScript SPA is separate from the Java 21 Spring Boot application. Axios calls `/api`; Vite and Nginx proxy it. The browser never calls localhost to reach another service. The backend owns business rules, validation, RBAC, allocation locks and subscription entitlement.

## Tenant and access model

`businesses` is the account boundary. Operational rows carry `business_id` with foreign keys. `AppPrincipal` is derived from the authenticated session and never from a request body. Repositories use explicit business-scoped queries. Staff are restricted to assigned properties; business admins and owners can access all properties in their business. Configurable role permissions are stored per business/role/module and fall back to safe defaults.

## Core relationships

- Business → Properties → Floors → Rooms → Beds
- Business → Users → Property assignments and role permissions
- Enquiry → Activities, follow-ups and bookings → reserved bed → tenant → occupied bed
- Tenant → payments/deposits, complaints, agreements, documents, visitors and activity history
- Business → Ledger entries (property/tenant references, unique invoice/receipt numbers)
- Business → Notifications, immutable audit logs, subscription, invoices, plan requests and platform-only activity history

## CRM and allocation

Enquiry phone numbers are normalized for duplicate detection and business-row locking serializes create/update checks. Pipeline stages, assignment/property guards and lost reasons are enforced by dedicated endpoints. Follow-ups can be scheduled, rescheduled, completed or cancelled; closed enquiries cancel open reminders. Booking, conversion and checkout use dedicated endpoints; generic record mutation and room status APIs cannot bypass these workflows. Pessimistic row locks and optimistic bed versioning protect allocation. The CRM overview aggregates scoped pipeline, source, owner and reminder data; linked enquiry activity and bookings are visible in tenant history. A bed linked to a reservation or tenant cannot be released through generic room editing. Room creation/editing enforces aggregate subscription bed capacity, not a fixed room/floor/bed cap. Room numbers are unique within a property; bed labels continue past Z (AA, AB, …); room rent defaults to new stays and individual bed overrides can be set without changing existing agreements.

## Financial rules

Amounts use `BigDecimal`. Paid operating categories contribute to collected revenue; security deposits and booking amounts do not. Pending operating dues exclude those liabilities. Cancelled and refunded transactions do not count as revenue. Checkout refunds plus deductions cannot exceed the declared deposit. Financial history is preserved through soft deletion and audit records. Reports scope records to the selected property and India date range; matching invoice/payment records are deduplicated and legacy ledger-only entries are included without duplication. Recurring rent schedules use tenant locks, a unique tenant schedule and a business-unique monthly invoice number; manual and scheduled runs are idempotent. PDFs are downloadable payment records, not GST tax invoices. Rent cycles use the business billing day or an active tenant-specific recurring schedule; joining dates can move the first due date. Explicit received-rent approval updates payments, linked invoices and the ledger, rejects overpayment, requires a reference for partial approvals and is idempotent for repeated references. Checked-out tenants are included only for explicitly recorded outstanding dues. Reminders are business/tenant/due-date unique; scheduled and manual runs share the same service, queue without SMTP, retry failures/queued messages once daily and never send a second successful message for the same cycle.

## Subscription lifecycle

A business starts with a 14-day trial. Subscription states are TRIAL, ACTIVE, PAST_DUE, EXPIRED, SUSPENDED and CANCELLED. Expired trials block writes but allow reads and billing access. Active subscriptions receive a three-day grace period after expiry. Each subscription covers exactly one non-archived property; a business holds an aggregate `property_slots` quantity. Beds are limited per property (Starter 50, Growth 250, Business 1,000, Enterprise unlimited); staff limits are business-wide and deduplicate matching email addresses across staff records and invited users. Existing non-archived property slots are grandfathered for the current access period only; V13 records it and marks pre-change invoices `LEGACY`. Full checkout and renewals cover all current slots; additional slots on the same paid unexpired plan/cycle are prorated over 30/365 days without extending expiry. A multi-slot legacy invoice cannot renew for a single property; a new full invoice is required. Razorpay checkout signatures and captured payments are verified server-side; webhook signatures and invoice amount/currency are checked before activation. Manual invoices require explicit platform-admin verification and a unique reference.

The platform console separates lifetime paid customers (distinct businesses with positive paid invoices), current paid active access, complimentary grants, trials and pending invoices. MRR/ARR include paid ACTIVE/PAST_DUE subscriptions only; annual prices are normalized over 12 months. Trials, pending invoices and complimentary access do not inflate recurring revenue. Manual invoice creation is separate from payment verification and access activation. Invoice `quantity` is explicit and `kind` distinguishes FULL, ADDON and LEGACY; historical invoice amounts are preserved and not multiplied. Aggregate current paid subscription amount includes all property slots for MRR; legacy historical amounts remain unchanged. Plan-request approval is review-only. Suspension stores the prior access state and resumption does not fabricate paid days. Platform-only activity records capture invoice, request, trial and access actions without exposing admin notes through tenant audit APIs.

## Security and integrations

Public self-registration returns 403. Only a super admin can provision a verified owner (business name, owner name, globally unique login email, password, plan, cycle, property quantity and trial days) and reset the owner password. Owner login remains available; password hashes are never exposed or logged. BCrypt password hashing; HTTP-only SameSite session cookies; CSRF cookie/header; session fixation protection; hashed reset/verification/invitation tokens; centralized API errors. SMTP is optional and reports provider acceptance/failure, never inbox delivery. Private document files are stored outside the web root, keyed by UUID and scoped to business/property/tenant; download is authenticated and audited with `private, no-store`. PDF/JPG/PNG signatures and 10 MB size are checked. Demo blobs use IndexedDB. Provider secrets belong in server environment variables.

## Remaining production work

Backend compilation and integration tests must run in a Java 21 JDK environment with Gradle/Maven access. MySQL migrations and concurrent allocation tests must be verified. Razorpay/SMTP credentials and webhook delivery must be tested in a sandbox account. Private document upload/download and recurring invoices/PDF are implemented but require Spring/MySQL verification. E-signature, WhatsApp Business API and production observability still require implementation or provider configuration. Rent email automation is implemented and requires configured SMTP plus `APP_AUTOMATION_ENABLED=true`; the frontend demo only simulates it.
