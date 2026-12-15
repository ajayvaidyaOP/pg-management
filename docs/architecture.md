# Staywise architecture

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

Enquiry phone numbers are normalized for duplicate detection and business-row locking serializes create/update checks. Pipeline stages, assignment/property guards and lost reasons are enforced by dedicated endpoints. Follow-ups can be scheduled, rescheduled, completed or cancelled; closed enquiries cancel open reminders. Booking, conversion and checkout use dedicated endpoints; generic record mutation and room status APIs cannot bypass these workflows. Pessimistic row locks and optimistic bed versioning protect allocation. The CRM overview aggregates scoped pipeline, source, owner and reminder data; linked enquiry activity and bookings are visible in tenant history. A bed linked to a reservation or tenant cannot be released through generic room editing.

## Financial rules

Amounts use `BigDecimal`. Paid operating categories contribute to collected revenue; security deposits and booking amounts do not. Pending operating dues exclude those liabilities. Cancelled and refunded transactions do not count as revenue. Checkout refunds plus deductions cannot exceed the declared deposit. Financial history is preserved through soft deletion and audit records.

## Subscription lifecycle

A business starts with a 14-day trial. Subscription states are TRIAL, ACTIVE, PAST_DUE, EXPIRED, SUSPENDED and CANCELLED. Expired trials block writes but allow reads and billing access. Active subscriptions receive a three-day grace period after expiry. Plan limits cover properties, beds and staff; staff usage deduplicates matching email addresses across staff records and invited users. Razorpay checkout signatures and captured payments are verified server-side; webhook signatures and invoice amount/currency are checked before activation. Manual invoices require explicit platform-admin verification and a unique reference.

The platform console separates lifetime paid customers (distinct businesses with positive paid invoices), current paid active access, complimentary grants, trials and pending invoices. MRR/ARR include paid ACTIVE/PAST_DUE subscriptions only; annual prices are normalized over 12 months. Trials, pending invoices and complimentary access do not inflate recurring revenue. Manual invoice creation is separate from payment verification and access activation. Plan-request approval is review-only. Suspension stores the prior access state and resumption does not fabricate paid days. Platform-only activity records capture invoice, request, trial and access actions without exposing admin notes through tenant audit APIs.

## Security and integrations

BCrypt password hashing; HTTP-only SameSite session cookies; CSRF cookie/header; session fixation protection; hashed reset/verification/invitation tokens; centralized API errors. SMTP is optional and reports provider acceptance/failure, never inbox delivery. No public identity-document URLs are generated. Provider secrets belong in server environment variables.

## Remaining production work

Backend compilation and integration tests must run in a Java 21 JDK environment with Gradle/Maven access. MySQL migrations and concurrent allocation tests must be verified. Razorpay/SMTP credentials and webhook delivery must be tested in a sandbox account. Private document upload/download, recurring invoices/PDF/e-signature, WhatsApp/reminder automation and production observability require additional implementation or configuration.
