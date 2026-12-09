# Identity, Access Control & Audit Trail — Engineering Audit

## Identity and authentication
- users represents internal Admin Dashboard staff accounts, not public booking customers.
- normalized_email is the unique login identity. Passwords are stored only as password hashes.
- Sessions store token hashes, expiry, revocation, and limited device metadata; raw bearer/session tokens are never persisted.
- MFA credentials store encrypted TOTP/authenticator secrets, never plaintext. Recovery codes are stored as one-way hashes and are single-use.
- Sensitive actions require a fresh MFA step-up challenge in the authorization layer. Enrollment is not active until verified; revoked credentials cannot satisfy step-up.
- MFA secrets, recovery codes, passwords, session tokens, payment evidence, and full identity documents must never enter logs.

## Authorization / RBAC
- Backend authorization is authoritative on every request. Frontend visibility is presentation only and never grants access.
- Default deny; grant only explicit permissions through roles. Role assignment and permission changes are audited.
- Role names are not security checks. Use stable permission codes and check the permission on each endpoint/use case.
- Finance permissions are independent from CMS permissions. Content Editor does not inherit Finance access; Finance access does not imply participant identity/evidence access.
- Participant records, restricted evidence, financial records, user/role administration, audit search/export, and disclosure each require distinct least-privilege permissions.
- Sensitive bulk export is a separate permission from ordinary record viewing.
- Do not create broad support access or permanent impersonation. Any future support grant must be scoped, time-bounded, approved, and fully audited; it is not inferred here.

## Audit event model
An audit event distinguishes three identities:
1. Actor — authenticated user or system process performing the action.
2. Target — record/entity being changed or accessed.
3. Data subject — participant/person whose personal data is involved, when applicable.

audit_events stores action, target type/UUID, optional subject type/UUID, outcome (SUCCESS/DENIED/FAILED), request correlation ID, actor, timestamp, optional reason/legal-basis reference, source IP, user-agent, and sanitized before/after/metadata.

Record at minimum:
- Login success/failure, MFA enrollment/verification/step-up/recovery, session revocation.
- Role/permission assignment, removal, and administrative changes.
- Participant/evidence view, sensitive search, export, download, disclosure, and denied access.
- Legal Hold open/change/close; retention deletion/anonymization; CMS publish/unpublish; payment verification/refund decisions and payout evidence changes.
- Authority disclosure includes verified authority/case reference and legal-basis reference; it is never an automatic data export.

Never put full NIK, identity document contents, payment proof bytes, raw tokens, passwords, MFA codes, or encryption keys into audit JSON. Store minimum identifiers and sanitized change summaries. Sensitive read events are logged without copying payloads into the log.

## Audit immutability and access
- Runtime application role may INSERT audit events and SELECT only where authorized; it must not UPDATE or DELETE them.
- Audit log access, search, export, and retention operations are themselves audited.
- Corrections are new events referencing the original event, never edits to history.
- Keep audit retention policy separate from participant, booking, and financial retention. Do not invent a universal retention duration.
- Index by target, subject, actor, timestamp, and request correlation.
- Audit write failure on high-risk mutations must fail closed or use a durable transactional outbox; never silently drop required audit records.

## Restricted evidence and retention
- Operational participant data, Departure Historical Records, Restricted Evidence Archive, and audit events remain separate layers.
- Departure History snapshots preserve registered participant references without recording physical attendance or copying names, NIK, or document contents.
- Restricted evidence is encrypted in private object storage with key reference, checksum, retention basis, and retention-policy reference. It is not a CMS MediaAsset/public URL.
- Legal Hold applies only to explicitly linked subjects while the case is active. Polymorphic subject pointers are validated against an allowlist in the service layer.
- No automated deletion occurs without an ACTIVE, approved retention policy. Retention durations remain unset until NUN/legal review establishes the applicable basis.
- When purpose and legal obligations end, erase/anonymize operational PII and evidence through a traceable process; backups follow bounded retention and deletion propagation.

## Required migration checks
- Composite and ordinary FKs match the dictionary and DDL.
- CHECK constraints for audit outcome and paired subject fields.
- Indexes for entity, subject, actor, and request correlation.
- Database role grants prevent audit UPDATE/DELETE.
- Tests cover denied access logging, successful sensitive access, export/disclosure audit, MFA step-up, role separation, Legal Hold scope, and retention worker skip behavior under active holds.
