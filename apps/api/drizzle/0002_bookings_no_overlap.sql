-- Only confirmed bookings occupy a time slot. Half-open ranges [starts_at, ends_at) allow
-- back-to-back bookings where one ends exactly when the next one starts.
ALTER TABLE "bookings"
  ADD CONSTRAINT "bookings_hall_no_overlap"
  EXCLUDE USING gist (
    "hall_id" WITH =,
    tstzrange("starts_at", "ends_at", '[)') WITH &&
  )
  WHERE ("status" = 'confirmed');
