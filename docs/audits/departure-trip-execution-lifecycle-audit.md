# Departure & Trip Execution Lifecycle Audit

## Scope

Audit the Departure, Meeting Point assignment, capacity allocation, operator cancellation, Trip Execution, operational checklist, crew assignment, and Departure History contracts across the logical schema, Data Dictionary, and DDL design.

## Findings and resolutions

### 1. Departure and Meeting Point ownership

- `departures.price_package_id` remains nullable for a Private Trip special Departure created from an accepted Private Trip Offer.
- `departure_meeting_points` is the public Open Trip mapping between a package-backed Departure and the Meeting Points that can be selected for it. It must not be used as the source of Meeting Point truth for Private Trip.
- A `departure_meeting_points` row therefore requires `price_package_id`; `itinerary_variant_id` may remain nullable while an Admin is configuring the Departure, but an Open Trip booking cannot be accepted until the matching itinerary variant is configured.
- Its Departure ownership FK is `(departure_id, travel_product_id) → departures(id, travel_product_id)`. This remains enforceable even when a Private Trip special Departure has no package; the mapping table itself is package-backed.
- Package/product, package/Meeting Point eligibility, package/currency, and itinerary-variant/product/package relationships remain separate composite constraints.
- `bookings.meeting_point_id` always references the Meeting Point master. Open Trip selection is validated against `departure_meeting_points` in the booking transaction. Private Trip selection is validated against the accepted Offer using `(private_trip_offer_id, meeting_point_id) → private_trip_offers(id, meeting_point_id)`. A universal Booking→DepartureMeetingPoint FK is invalid because Private Trip does not use that mapping.

### 2. Capacity and manifest

- `capacity_allocations.capacity_units` is the number of capacity units consumed; `participant_count` is the number of people. They are deliberately separate.
- Open Trip uses `capacity_unit = PARTICIPANT`, so capacity units equal active participant count.
- Private Trip uses `capacity_unit = GROUP`, so one Booking allocates one group unit while retaining the actual participant count.
- The allocation row, Departure counter, and Booking transition are updated atomically. The counter is a cache; active allocation rows remain the source for reconciliation.
- One active allocation is allowed per Booking. Released allocations remain as history; reschedule releases the old allocation and creates a new allocation sequence on the target Departure.
- The live manifest aggregates participants from active allocations and their Bookings. Finalized Departure History uses immutable participant-reference snapshots, not live Booking queries.

### 3. Operator cancellation and reschedule

- One operator cancellation event is recorded per Departure, separately from customer cancellation requests.
- Each affected Booking receives one resolution per event, keyed by `(departure_cancellation_event_id, booking_id)`.
- `customer_choice` is either `FULL_REFUND` or `RESCHEDULE`. A full refund has no target Departure; reschedule requires a different target Departure and a target schedule snapshot.
- The reschedule snapshot preserves the target date, Meeting Point, and itinerary at the time the choice is processed. The original Booking price snapshot remains immutable; no additional payment obligation is created because the agreed operator reschedule is without additional charge.
- Refunds remain linked to actual recognized payment transactions. A Booking with DP paid and balance unpaid refunds only the money actually received; no synthetic payout is created for an unpaid balance.
- Customer-side cancellation/refund eligibility and amounts remain outside this audit and await NUN.

### 4. Trip Execution and final history

- `trip_executions` is an operational record, unique per Departure. It is created when a Departure actually starts; a Departure cancelled before starting has no TripExecution.
- TripExecution lifecycle is separate from Booking status and Departure lifecycle. It tracks execution progress; it is not the immutable archive.
- A terminal Departure produces an immutable `departure_history_records` snapshot even when it was cancelled before execution. A history record may therefore have a null `trip_execution_id`.
- The snapshot records Departure/product/package/Meeting Point/itinerary/crew and operational facts. Corrections are appended as a new revision; prior history is not overwritten.
- `departure_history_participants` stores participant and Booking references plus attendance/departure flags, but no names, NIK, or identity documents. Participant FK may become null after lawful erasure while the opaque reference snapshot remains.

### 5. Checklist and crew history

- A checklist record previously referenced only the mutable checklist item. Editing a template could therefore rewrite the apparent meaning of an old execution.
- Each checklist record now snapshots checklist name, scope, item label, sort order, and required flag when instantiated for a TripExecution. The template FK remains for traceability; snapshots preserve the historical wording and requirement.
- Crew profiles are not login accounts. Crew assignment role uniqueness is not forced until the operational role policy is confirmed; Departure History captures the assigned crew snapshot.

## Lifecycle invariants to implement

1. Departure time window is valid: end after start, booking open before booking close, and booking close no later than start.
2. Capacity total and allocated values are nonnegative; allocated never exceeds total.
3. Every active allocation has positive capacity units and participant count; released allocations have a release timestamp.
4. `capacity_allocated = SUM(capacity_units WHERE allocation.status = ACTIVE)`; counter and allocation changes commit together.
5. Open Trip Booking uses a package and an allowed Departure Meeting Point; Private Trip Booking uses an accepted Offer and the same Meeting Point as that Offer.
6. Private Trip special Departure may have no package; it must not be forced through the Open Trip Meeting Point mapping.
7. `RESCHEDULE` requires a target Departure and target schedule snapshot; `FULL_REFUND` does not. Both preserve the agreed no-additional-charge rule.
8. TripExecution is unique per Departure and its completion timestamp cannot precede its start.
9. Departure History and checklist snapshots are append-only/immutable; participant PII is not copied into the historical roster.

## Remaining business items (not blockers)

- Customer-side cancellation/refund policy, cancellation reason categories, and exact attendance/check-in fields remain for the NUN meeting.
- Crew role naming/uniqueness and checklist scope/labels are operational configuration; the schema does not invent NUN's content.
