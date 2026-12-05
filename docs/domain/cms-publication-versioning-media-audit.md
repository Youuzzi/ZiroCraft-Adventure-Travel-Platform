# CMS Publication, Content Versioning & Media Lifecycle Audit

## Decision
Public APIs read immutable published snapshots. Mutable CMS editing tables are never the source of public content or Booking prices.

## Content owners and revisions
- Pages, TravelProducts, and the singleton SiteConfiguration each own a current draft pointer and a published revision pointer.
- Revision rows contain complete content snapshots and are immutable after publication. An edit creates a new DRAFT revision; it never mutates the public version.
- Composite owner/revision FKs bind each pointer to a revision belonging to the same owner.
- Only one DRAFT revision may exist per owner. Revision numbers are unique per owner.
- Publishing is atomic: lock owner and draft; validate fixed template/schema and media; supersede previous published revision; publish the draft; update published pointer; clear draft pointer; set owner PUBLISHED.
- Unpublish sets owner status UNPUBLISHED and preserves the last published revision.
- Authenticated preview reads the draft pointer. Public APIs read only the published pointer and only when owner status is PUBLISHED.

## Fixed templates and source records
- Page template keys are code-defined allowlists. Structured content is validated against the selected fixed template; no page builder or arbitrary components.
- TravelProduct revision snapshots freeze product copy, packages, inclusions, facilities, requirements, safety notices, Meeting Points, itinerary variants, and media references.
- Price packages, facilities, requirements, safety notices, Meeting Points, itinerary, product media, navigation, FAQ, and gallery tables remain Admin editing/source records. Their published representation is copied into immutable snapshots.
- SiteConfiguration revisions snapshot global header/footer, navigation, FAQ, and site-wide SEO/default metadata.
- Article records remain non-public/out of V1 until their revision lifecycle is designed.
- Slug changes are explicit route-renaming operations with redirect records; draft content edits do not silently change routes.

## Media controls
- Binary files live in object storage; PostgreSQL stores opaque storage keys and metadata.
- Revision-scoped join tables bind media to Page, TravelProduct, or SiteConfiguration revisions, including role, ordering, alt text, and caption.
- Public media delivery requires both scan_status=CLEAN and visibility=PUBLIC.
- Private payment evidence and restricted identity documents are never attached to public CMS revisions.
- Revision-media references use RESTRICT semantics. Assets referenced by published/historical revisions cannot be physically deleted until relevant references are lawfully retired.
- Unreferenced object deletion is an asynchronous retention/outbox workflow, not a synchronous cascade.

## Required enforcement
- Owner status: DRAFT/PUBLISHED/UNPUBLISHED. PUBLISHED and UNPUBLISHED require a published revision pointer.
- Revision state: DRAFT/PUBLISHED/SUPERSEDED/DISCARDED; partial unique index permits one DRAFT per owner.
- Composite FKs enforce pointer ownership; ordinary single-column FKs are insufficient.
- Revision and revision-media records are immutable after publication.
- Public product listing, product detail, package prices, and Booking price resolution use the published TravelProduct snapshot, never mutable draft/source rows.
- Draft package edits cannot change published prices or existing Booking snapshots.
- Media scan and visibility are checked during publication and public delivery; a clean private asset is still not public.

## Business boundary
NUN supplies copy, images, prices, inclusions, itinerary details, Meeting Point descriptions, and publication choices. ZiroCraft supplies fixed templates, validation, revision lifecycle, atomic publishing, media safety, and access controls. No unresolved NUN policy is needed to complete this technical contract.
