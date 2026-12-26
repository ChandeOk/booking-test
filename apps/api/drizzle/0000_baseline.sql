-- Baseline migration: btree_gist is required by the bookings exclusion constraint (stage 6).
CREATE EXTENSION IF NOT EXISTS btree_gist;
