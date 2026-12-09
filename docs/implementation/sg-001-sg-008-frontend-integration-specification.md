# SG-001 / SG-008 Frontend Integration Specification V1

> Status: **DOCUMENTATION BASELINE — FRONTEND APPLICATION NOT PRESENT IN THIS REPOSITORY BASELINE.** This is a client-integration contract for the future NUN website/Admin frontend. It defines required user-visible behavior and API interactions; it does not prescribe a visual design system or claim any frontend implementation exists.

## 1. Authority and scope

This document is subordinate to:
- [SG-001 Design V1](./sg-001-booking-public-checkout-design.md)
- [Restricted Evidence and Checkout Upload Contract](./restricted-evidence-and-checkout-upload-contract.md)
- [SG-008 Design V1](./sg-008-cms-media-purpose-isolation-design.md)
- [Booking/Payment API Contract](../api/api-contracts-booking-payment-v1.md)
- [CMS/Catalog API Contract](../api/api-contracts-cms-catalog-scheduling-v1.md)
- [Backend Authorization Matrix](./backend-authorization-matrix.md)
- [Backend Testing Specification](./backend-testing-specification.md)

The API contract is authoritative for routes, DTOs, permissions, and error codes. The UI must not invent endpoints or client-side business rules that conflict with it.

## 2. Shared frontend principles

- NUN public website branding and customer journey remain first-party. Do not send customers to a separate payment link or participant intake link.
- Treat server responses as authoritative for price, capacity, eligibility, upload state, payment state, publication state, and permissions.
- Never persist sensitive participant PII, NIK, KTP image bytes, health notes, signed upload targets, context credentials, or signed read URLs in localStorage, sessionStorage, analytics, browser logs, or error-report payloads.
- Keep anonymous checkout context credentials in the server-issued Secure/HttpOnly cookie. JavaScript must not read or copy the credential.
- All mutating requests include the required Origin/CSRF behavior and credentials policy. Frontend and API origins must be configured consistently.
- Never send purpose, visibility, owner, scan status, object key, storage provider, or scanner result as authoritative client input.
- Preserve stable server-issued slot/resource IDs when cards or rows are reordered.
- Use accessible labels, keyboard navigation, focus management, announced validation errors, reduced-motion support, and clear loading/disabled states.
- Never imply success before the server confirms it. Pending upload scan, pending payment verification, and Booking confirmation are distinct states.

## 3. SG-001 public checkout journey

### 3.1 Entry and checkout context
1. Customer selects an eligible Open Trip Departure or enters a valid Private Trip Offer acceptance journey.
2. Website displays authoritative participant count and required checkout details.
3. Frontend calls `POST /public/checkout/contexts` with exactly one typed target and participant count.
4. Server sets the protected checkout context cookie and returns opaque context/slot identifiers.
5. Frontend keeps slot IDs in in-memory checkout state and associates each form card with its slot. Reordering cards must not change the binding.
6. If target or participant count changes, discard the old context through the documented lifecycle and create a new one. Do not mutate the existing context's target/count locally.

### 3.2 Booker form
Collect required legal name, WhatsApp number, and email. Display format guidance and inline validation, but submit canonical values according to API contract. The Booker is the person placing the order; do not merge Booker fields into participant records.

### 3.3 Participant forms
Render one distinct form section per participant slot. Collect all required participant fields before submission:
- Legal name as KTP.
- Date of birth (Indonesian display format DD/MM/YYYY; API date format per contract).
- NIK as text input, not numeric input; preserve leading zeroes and prevent scientific notation.
- Gender choices displayed as `Laki-laki` and `Perempuan`, submitted as `MALE` and `FEMALE`.
- KTP address and official hiking/SIMAKSI booking code. Participant WhatsApp is not a required V1 field; Booker WhatsApp/email are collected separately.
- Emergency contact name, relationship, and phone.
- Optional health/allergy notes according to the canonical contract.

Display WNI-only and minimum-age-17 eligibility before final submission. Do not add a nationality selector, passport field, guardian/minor flow, or participant self-confirmation. Do not describe NIK/KTP as an automated nationality verification.

### 3.4 KTP_FRONT upload
- Show only the front-side KTP upload control.
- Accept JPEG/PNG up to the single configured 10 MiB limit. HEIC must not be offered while disabled.
- Create an upload intent for the exact context and participant slot. Upload directly only to the returned short-lived write-only target using required headers.
- Call completion endpoint after transfer; poll/read safe status using the API contract.
- Display states: selecting, uploading, verifying, scanning, clean/ready, rejected, retryable error, expired.
- The participant cannot submit checkout until every participant slot has a CLEAN KTP_FRONT intent.
- Do not preview or expose a permanent private file URL. Any local preview must be transient and revoked when no longer needed.
- On rejection/error/expiry, explain the safe next action and create a new intent only through the documented API flow. Never reuse an intent for another participant.
- A successful browser transfer is not a successful scan or completed Booking.

### 3.5 Booker attestation and review
- Display the canonical Booker-level attestation text/version supplied by product/API contract.
- Require an explicit affirmative action before submission.
- Do not ask every participant to confirm individually.
- Show a final review of participant count, non-sensitive summary, selected trip/package/add-ons, and server-quoted price. Avoid echoing full NIK, full address, health notes, or KTP image in the review screen.
- Frontend does not create timestamps or attestation version values.

### 3.6 Open Trip submit
- Submit one `POST /public/bookings` with the required Idempotency-Key and exact participant count, participant slot IDs, CLEAN upload intent IDs, Booker data, participant data, attestation boolean, and selected payment plan according to API contract.
- Prevent accidental double-submit while request is in flight, but rely on server idempotency for retries/reloads.
- If response is lost, retry with the same idempotency key and same logical payload; do not generate a new key for an uncertain submission.
- On success, navigate to the first-party Booking/payment page using the safe response route/reference and verified access context established by the backend.
- Show Booking as PENDING_PAYMENT until server reports otherwise. Never show CONFIRMED merely because checkout succeeded.

### 3.7 Private Trip Offer acceptance
- Preserve verified Offer-recipient context and bind checkout context to the exact Offer.
- Show immutable Offer terms, schedule, price, participant count, and expiry from the server.
- Collect Booker and one form per participant, KTP_FRONT per participant, and one Booker-level attestation.
- Submit through the canonical Offer acceptance endpoint using the same idempotency behavior.
- Do not create a separate Request or public Booking before successful acceptance. Show conversion outcome only after server success.

## 4. SG-001 payment journey

- Payment remains within the NUN website's Booking experience.
- Render payment instructions only from the verified Booking access context and server response; do not expose bank configuration to unverified callers.
- Support the current V1 plan vocabulary: FULL 100%, or one aggregate Booking-level DP payment of 50%, 60%, or 70% followed by one final payment of the entire remaining balance. No third installment and no participant-level payment allocation/status.
- Display expected stage amount, aggregate amount received/verified, outstanding Booking balance, and due date only when returned by the server. Do not show or infer payment status per participant.
- Render Booking lifecycle status and PaymentObligation status separately. A Booking may be `CONFIRMED` while its PaymentObligation is `PARTIALLY_PAID` until the remaining balance is paid by H-3. `UNPAID`, `PARTIALLY_PAID`, and `PAID` describe the aggregate Booking obligation, not individual participants.
- Render the fixed DP choices 50%, 60%, and 70% through a percentage stepper with 10-point increments alongside FULL 100%. Submit `depositPercentage` only; do not send a client-calculated `depositAmount` or allow arbitrary percentages. Display the backend-calculated nominal and remaining balance. Render the server-provided expected amount.
- For initial `FULL`/`DEPOSIT` payment instructions, display the server-provided `validUntil` timestamp and derive the 15-minute countdown from it. `validUntil` is an ISO 8601 UTC server value; the countdown is display-only and cannot extend or decide the deadline. Reissued instructions/payment-method selection must not reset it. The 15-minute rule does not apply to a later `BALANCE` instruction.
- If the deadline is reached without a verified timely payment, stop presenting the instruction as payable, refresh Booking/payment status from the API, and show the expired state with a clear restart/contact-support path. Do not create a new instruction, reacquire capacity, or reactivate the expired Booking from the browser.
- When the deadline passes, refresh payment-instructions/Booking state. Render `bookingStatus=EXPIRED` with no active instructions when returned by the server; do not infer expiry locally. A provider callback may arrive after the displayed deadline: render the backend's authoritative reconciliation/confirmed state and never infer lateness solely from webhook delivery time. Customer-entered transfer timestamps are not authoritative.
- Payment proof upload uses the Payment domain endpoint and server-derived PAYMENT_PROOF purpose. Do not reuse KTP upload UI state or Restricted Evidence APIs.
- Show proof transfer, scan, submission, verification, accepted/rejected/exception states distinctly.
- A submitted proof is not a recognized payment and does not confirm Booking.
- Show CONFIRMED only after backend reports confirmation. If confirmation is pending Operations registration, show a neutral processing state and poll/read status through supported API. Keep the Booking status and aggregate PaymentObligation status visible as separate values.
- Do not introduce hosted checkout redirects, external payment links, or participant intake links.

## 5. SG-001 error and recovery behavior

| API/domain outcome | UI behavior |
|---|---|
| Context expired/revoked | Explain checkout expired; restart context and re-enter required data safely |
| Context/slot mismatch | Stop submission; do not silently remap uploads |
| Participant validation error | Associate field errors with correct slot; preserve non-sensitive form state in memory |
| Age ineligible | Explain V1 age rule without exposing server internals |
| Upload pending scan | Keep checkout blocked; show processing and retry/poll |
| Upload rejected | Explain file requirements; allow a new intent |
| Rate limited | Respect Retry-After when provided; avoid aggressive retry |
| Capacity/price changed | Refresh authoritative availability/quote and ask customer to review changes |
| Idempotency conflict | Stop automatic retry; show recoverable support error |
| Payment pending verification | Show submitted/pending, not paid |
| Payment instruction expired | Stop payment CTA for that instruction; refresh authoritative status and show expired/restart guidance without automatic Booking reactivation |
| Late/ambiguous provider payment | Show reconciliation/pending-support state returned by server; never show paid/confirmed based only on client timer or transfer claim |
| Generic server error | Show correlation reference; never echo PII or raw provider errors |

Do not persist sensitive form values across browser restart. If a refresh loses in-memory data, the UI may restart checkout context; it must not invent a recovery token or store the context credential in JavaScript-accessible storage.

## 6. SG-008 Admin media integration

### 6.1 CMS media library
- CMS media UI calls only CMS-specific list/read/upload/complete/attach routes.
- The server assigns `CMS_CONTENT`; UI does not send purpose or visibility as a trusted field.
- Show only assets returned to the CMS actor under CMS permission and resource scope.
- Upload JPEG/PNG within the server-provided policy. Show progress, verification, scan status, and actionable errors.
- A CLEAN asset may still be PRIVATE or unattached; do not equate CLEAN with publishable/public.
- Preview must use a short-lived authorized delivery response, not a storage key or permanent bucket URL.
- Attach media only through the CMS resource/revision workflow. Display usage role and publication status returned by server.

### 6.2 Catalog media library
- Catalog uses Catalog-specific routes and receives only `CATALOG_CONTENT`.
- Never reuse CMS list endpoints or allow cross-domain selection.
- Attach to the correct Catalog entity/revision and usage role.
- Public availability depends on CLEAN + PUBLIC + current published revision and allowed usage role.

### 6.3 Payment, Refund, and Finance attachments
- These are separate domain flows, not part of the CMS media library.
- Payment uses PAYMENT_PROOF; Refund uses REFUND_PROOF; Finance uses EXPENSE_ATTACHMENT. Purpose and RESTRICTED visibility are server-derived.
- UI displays safe metadata and scan state, never public preview or permanent URL.
- Binary read requires the specific permission and resource scope. Metadata visibility does not imply file-read permission.
- A source association is not shown as complete until the server confirms the one-time claim.
- Restricted Evidence/KTP is not part of any MediaAsset picker or media library.

## 7. SG-008 upload and delivery states

| State | UI behavior |
|---|---|
| AUTHORIZED | Upload target available; show expiry countdown if provided |
| UPLOADED / PENDING_SCAN | Show processing; prevent attach/publish/financial claim where contract requires CLEAN |
| CLEAN | Show verified/clean; continue only if purpose, owner, visibility, and resource state permit |
| REJECTED | Block use; explain safe remediation; do not offer bypass |
| QUARANTINED | Block use and public delivery; show restricted administrative state |
| EXPIRED / REVOKED | Disable old target; create a new intent through domain route if still allowed |
| DELETING / DELETED | Treat as unavailable; never restore as claimable |
| MEDIA_SCAN_PENDING | Retry/poll according to server guidance; do not create source association |
| Authorization denied | Do not reveal whether another domain's asset exists |

Public pages must handle missing/unavailable media gracefully. Do not cache a private or superseded asset in a public client cache. On publish/unpublish or media replacement, honor server cache invalidation/version behavior.

## 8. Accessibility, privacy, and security

- Labels and instructions must identify each participant slot without exposing NIK in DOM IDs, analytics, or telemetry.
- Announce asynchronous upload/scanning states to screen readers.
- Provide keyboard-accessible upload, remove/retry, participant reorder, and review actions.
- Avoid color-only status communication.
- Clear transient object URLs and file references when the component unmounts or file changes.
- Do not send participant values, KTP metadata, payment proof, or restricted asset details to analytics/session replay.
- Do not log request bodies or attach raw API response payloads to client error reports.
- Protect against stale tabs: server context expiry and idempotency remain authoritative.
- Do not bypass API authorization by assuming a hidden button is sufficient security.
- Respect server-provided permissions and errors; UI gating is usability only.

## 9. Frontend component and state boundaries

Suggested logical UI units:
- CheckoutContextController
- BookerForm
- ParticipantSlotList / ParticipantForm
- RestrictedKtpUpload
- BookerAttestation
- CheckoutReview
- PaymentStagePanel / PaymentProofUpload
- CmsMediaLibrary / CmsMediaUploader
- CatalogMediaLibrary / CatalogMediaUploader
- RestrictedAttachmentPanel per owning domain

Keep form state per slot. Separate sensitive in-memory form state from non-sensitive navigation state. Upload intent state must be keyed by context + participant slot + evidence type. Media state must be keyed by domain + resource + asset ID, never just filename.

Do not create a universal upload component that lets callers choose a purpose string. A shared low-level transfer widget may accept an already-authorized domain intent and policy, but the owning domain must create and complete the intent.

## 10. Frontend acceptance criteria

### SG-001
- Open Trip and Private Trip paths use the correct typed context target.
- Exact participant count and stable slot bindings survive reorder.
- All required fields and age/eligibility feedback are correct.
- NIK is handled as a string and leading zeroes survive.
- UI labels map to canonical gender codes.
- Only KTP_FRONT JPEG/PNG <= configured size is offered.
- Checkout is blocked until all participant evidence is CLEAN.
- Booker attestation is one group-level declaration.
- Idempotent submission cannot create duplicate Booking on retry.
- Payment remains first-party and pending proof is never displayed as paid/confirmed.
- Aggregate payment totals/statuses are displayed at Booking level; no per-participant payment status is shown.
- A verified DP selected at 50%, 60%, or 70% can yield Booking `CONFIRMED` with PaymentObligation `PARTIALLY_PAID`; the UI must not treat this as inconsistent.
- Sensitive data is absent from browser storage, analytics, logs, and session replay.

### SG-008
- CMS and Catalog media libraries are isolated.
- Purpose/visibility/scan status are never client-authoritative.
- Upload state and scan state are distinct and accurately rendered.
- Unclean, rejected, quarantined, private, stale, and wrong-purpose assets cannot be attached/published/delivered.
- Financial attachments remain restricted and separate from CMS/Catalog.
- Restricted Evidence never appears in MediaAsset UI.
- Metadata and binary read permissions are distinct.
- Expiry, retry, deletion, and cache invalidation behavior follows server responses.

## 11. Related documents

- [SG-001 Runtime Implementation Specification](./sg-001-runtime-implementation-specification.md)
- [SG-008 Media Runtime Implementation Specification](./sg-008-media-runtime-implementation-specification.md)
- [SG-001 Design V1](./sg-001-booking-public-checkout-design.md)
- [SG-008 Design V1](./sg-008-cms-media-purpose-isolation-design.md)
- [Booking/Payment API Contract](../api/api-contracts-booking-payment-v1.md)
- [CMS/Catalog API Contract](../api/api-contracts-cms-catalog-scheduling-v1.md)
- [Backend Authorization Matrix](./backend-authorization-matrix.md)
- [Backend Testing Specification](./backend-testing-specification.md)
- [SG-001 / SG-008 Documentation and Test Traceability](./sg-001-sg-008-documentation-and-test-traceability.md)
