# CMS Publication, Content Versioning & Media Lifecycle Audit

## Findings

1. Pages had both mutable content fields and a separate published_content JSON value, while page_revisions already stored content snapshots. This created two competing publication sources and no explicit current-draft pointer.
2. TravelProduct had a published_revision_id but no current_draft_revision_id. Its public content and child relations could therefore drift from the revision that was meant to be published.
3. Mutable product relations (packages, inclusions, facilities, requirements, safety notes, Meeting Points, itinerary variants, and product media) must not be read directly by public APIs or Booking pricing after a draft edit.
4. Page and product revision snapshots contained media references without relational FK-backed revision-media associations.
5. Navigation, FAQ, and site header/footer content had no single immutable published configuration snapshot. Gallery and product media associations also needed a clear draft-versus-published boundary.
6. Media scan status and visibility need to be independent: a file can be clean but private, or public but quarantined. Public delivery must require both CLEAN and PUBLIC.
7. Articles had no revision lifecycle and are not part of the agreed V1 page/catalog CMS scope; they remain non-public/future until a revision contract is approved.

## Resolved content model

- Pages, TravelProducts, and the singleton SiteConfiguration use explicit current_draft_revision_id and published_revision_id pointers.
- Their revision tables are the authoritative content source. Each revision stores a complete immutable content_snapshot, including all fields and related content needed by the public renderer.
- Pages keeps stable identity and routing fields only: slug, template_key, status, revision pointers, and timestamps. Public title/content/SEO live in page_revisions.content_snapshot.
- TravelProducts keeps stable identity and catalog ownership fields only: slug, participation_type, status, revision pointers, and timestamps. Name, descriptions, facilities, packages, inclusions, Meeting Points, itinerary, safety, and media references are frozen in travel_product_revisions.content_snapshot.
- SiteConfiguration revisions snapshot header/footer, navigation, FAQ, site-wide SEO/default metadata, and other fixed global chrome. Existing navigation/FAQ tables remain editing sources; public APIs read the published configuration snapshot.
- PricePackage, package inclusions, facilities, requirements, safety notices, Meeting Points, itinerary variants, product_media, gallery albums/items, navigation, and FAQ tables are editing/source records. Publishing copies their validated state into the corresponding immutable revision snapshot. Public APIs and Booking pricing never read these mutable source tables directly.
- The existing pages.published_content duplicate is removed. A published revision pointer is the single source of truth.
- ON/OFF changes the owner status only; it does not delete or rewrite a published revision. UNPUBLISHED retains the last published revision.
- Editing a published item creates a new DRAFT revision. Public content remains on published_revision_id until the new revision is published.
- Preview reads current_draft_revision_id and is Admin-authenticated; public endpoints only read published_revision_id when owner status is PUBLISHED.

## Revision lifecycle

- Owner status: DRAFT, PUBLISHED, UNPUBLISHED.
- Revision state: DRAFT, PUBLISHED, SUPERSEDED, DISCARDED.
- Only one DRAFT revision per Page, TravelProduct, or SiteConfiguration is active at a time.
- Publish is one transaction: lock owner and draft revision, validate the fixed template/schema, validate all referenced media, mark previous published revision SUPERSEDED, mark the draft PUBLISHED, update published_revision_id, clear current_draft_revision_id, and set owner status PUBLISHED.
- Unpublish sets owner status UNPUBLISHED and preserves published_revision_id and revision history.
- Slugs remain stable identity/routing values. A slug change is an explicit rename operation with a slug_redirects record; draft content edits do not silently change public routes.

## Media lifecycle

- Add revision-scoped media join tables for Page, TravelProduct, and SiteConfiguration revisions. They hold media_asset_id, usage_role, sort_order, alt_text, caption, and creation time.
- MediaAsset storage_key is an opaque storage identifier, not a public URL. Binary data stays in object storage, not PostgreSQL.
- scan_status allowlist: PENDING_SCAN, CLEAN, REJECTED, QUARANTINED. visibility allowlist: PUBLIC, PRIVATE, RESTRICTED.
- Public publication/delivery requires scan_status=CLEAN and visibility=PUBLIC. Private payment evidence and restricted documents never enter public revision media.
- Revision-media FKs use RESTRICT semantics. A media asset referenced by a published or historical revision cannot be physically deleted; unreferenced object deletion runs through retention/outbox processing.
- Media size_bytes must be nonnegative. Storage key is unique. Content type and size limits are validated by the upload service.

## Fixed-template and V1 boundaries

- Page template_key is a code-defined allowlist. content_snapshot is validated against that template's fixed structured schema. Admin can fill fields and reorder only explicitly supported repeated items; Admin cannot create arbitrary components or layouts.
- The CMS is not a page builder.
- Articles remain future/non-public in V1 until article revisioning is designed.
- Navigation, FAQ, and header/footer are published through SiteConfiguration snapshots; gallery and product media are published through Page/TravelProduct revision media.
- Public catalog and Booking creation resolve the published TravelProduct revision snapshot. Draft price/package changes do not affect public prices or existing Booking snapshots.

## Required SQL integrity

- Composite owner/revision FKs ensure current_draft_revision_id and published_revision_id belong to the same Page, TravelProduct, or SiteConfiguration.
- Unique (id, owner_id) targets on each revision table.
- Partial unique index for one DRAFT revision per owner.
- Owner status CHECK ensures PUBLISHED/UNPUBLISHED always has a published_revision_id; DRAFT may not claim a published revision.
- Revision-state CHECK/transition enforcement and immutable published revision protections.
- Unique revision-media associations and nonnegative sort_order.
- Media public-read eligibility is validated in the publish transaction and public query policy; it is not inferred from a filename or URL.

## No unresolved NUN policy is required to complete this design

Content field names and values remain NUN-managed. The platform defines the fixed templates, revision pointers, publication transaction, media lifecycle, and access controls.