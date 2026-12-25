-- H-3 is the final payable Jakarta calendar day. The durable deadline is H-2 00:00 Asia/Jakarta.
-- Recalculate active participant assignment deadlines from the assigned Departure's local calendar date.
UPDATE booking_participant_departure_assignments assignment
SET balance_due_at = (
  date_trunc('day', departure.starts_at AT TIME ZONE 'Asia/Jakarta')
  - INTERVAL '2 days'
) AT TIME ZONE 'Asia/Jakarta'
FROM bookings booking
JOIN payment_obligations obligation ON obligation.booking_id = booking.id
JOIN departures departure ON departure.id = (
  SELECT active_assignment.departure_id
  FROM booking_participant_departure_assignments active_assignment
  WHERE active_assignment.id = assignment.id
)
WHERE assignment.booking_id = booking.id
  AND booking.status = 'CONFIRMED'
  AND obligation.payment_plan = 'DEPOSIT_AND_BALANCE'
  AND assignment.status = 'ACTIVE'
  AND assignment.balance_due_at IS NOT NULL;
