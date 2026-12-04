# Private Trip Request & Offer Lifecycle Audit

## Scope

Audit the Private Trip Request → Offer revision → customer acceptance → Departure/Booking/Payment/Capacity conversion path. This audit does not decide customer cancellation or refund policy.

## Findings

1. Request stores the customer's requested participant count, but Offer did not snapshot the agreed participant count even though the transaction contract says the Admin's offer includes it.
2. Booking referenced the Offer's product and currency but did not enforce that Booking participant count and grand total equal the accepted Offer.
3. Offer line rows validated nonnegative amounts but did not enforce row-local arithmetic between quantity, unit amount, and line total.
4. Acceptance serialized on the Offer row but did not explicitly lock the parent Request first, even though only one revision per Request may be accepted.
5. Offer/Booking Meeting Point consistency is covered by the composite private_trip_offer_id + meeting_point_id contract; this audit extends the same immutable conversion contract to participant count and total.

## Resolved design

- Add participant_count to private_trip_offers as the agreed count snapshot. It is independent of private_trip_requests.participant_count, which records the original request.
- Add target unique keys (id, participant_count) and (id, travel_product_id, currency, grand_total) on Offer.
- Booking conversion must match the accepted Offer's product, currency, grand total, participant count, and Meeting Point through composite FK constraints.
- A Private Trip Offer creates at most one Booking. A Request can have at most one accepted Offer revision.
- Offer line row check: line_total = ROUND(quantity * unit_amount, 2). Offer subtotal must equal the sum of its lines in the same transaction; this aggregate check is enforced by the application transaction, not a row CHECK.
- Acceptance lock order begins with PrivateTripRequest → PrivateTripOffer → Departure → Booking → PaymentObligation; the partial unique accepted-offer index remains the final concurrency guard.
- Offer conversion creates/assigns the Departure, Booking, payment obligation, and GROUP capacity allocation in one transaction. A Request alone never reserves capacity or creates payment obligations.
- accepted_at is populated only when the Booking conversion succeeds in the same transaction. If conversion fails, Offer remains SENT and no partial Departure/Booking/Payment/Capacity state survives.
- SENT/ACCEPTED Offer snapshots remain immutable. A material change creates a new revision. The accepted Offer is not edited after conversion.

## Lifecycle contract

### PrivateTripRequest

- SUBMITTED → UNDER_REVIEW → OFFERED → CONVERTED.
- A request can be cancelled/closed before conversion according to the Admin workflow.
- A request is not a Booking and does not reserve capacity.
- requested_end_date may be null; if present it cannot precede requested_start_date.
- participant_count must be positive.

### PrivateTripOffer

- DRAFT → SENT → ACCEPTED, with non-acceptance terminal/revision states DECLINED, EXPIRED, SUPERSEDED, or WITHDRAWN.
- Only DRAFT is editable. SENT is a customer-facing immutable commercial/schedule snapshot.
- SENT requires valid proposed schedule, Meeting Point reference+snapshot, and itinerary snapshot.
- valid_until must be later than creation; acceptance after expiry is rejected.
- ACCEPTED requires accepted_at, and accepted_at is set only after conversion commits.
- At most one ACCEPTED revision per Request.

### Booking conversion

- OPEN_TRIP continues to use a public PricePackage and an allowed Departure Meeting Point.
- PRIVATE_TRIP uses the accepted Offer as its sole source of price, participant count, Meeting Point, itinerary, and terms.
- Booking values must equal the accepted Offer snapshot: product, currency, grand total, participant count, and Meeting Point.
- The special Private Trip Departure may have no public PricePackage and does not create rows in the Open Trip departure_meeting_points mapping.
- capacity_unit = GROUP; one Booking consumes one group unit while its participant count remains the actual number of people.

## Engineering boundaries

- Offer line categories remain TRIP_SERVICE, TRANSPORT, and LODGING. TRANSPORT is a trip component, not vehicle rental; LODGING is only a Camping quotation component.
- No merchandise, equipment rental, fleet, or standalone lodging inventory is introduced.
- Acceptance proof channel/actor details can be enhanced later without changing the conversion invariants; do not invent an external account model now.
- Customer cancellation/refund policy remains a separate NUN decision.