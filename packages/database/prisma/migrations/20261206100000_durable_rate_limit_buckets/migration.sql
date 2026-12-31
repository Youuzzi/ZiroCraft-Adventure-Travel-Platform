CREATE TABLE "rate_limit_buckets" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "action" VARCHAR(64) NOT NULL,
  "scope_hash" VARCHAR(128) NOT NULL,
  "window_started_at" TIMESTAMPTZ(6) NOT NULL,
  "attempt_count" INTEGER NOT NULL DEFAULT 0,
  "blocked_until" TIMESTAMPTZ(6),
  "expires_at" TIMESTAMPTZ(6) NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
  CONSTRAINT "rate_limit_buckets_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "rate_limit_buckets_attempt_count_check" CHECK ("attempt_count" >= 0),
  CONSTRAINT "rate_limit_buckets_action_scope_window_key" UNIQUE ("action", "scope_hash", "window_started_at")
);

CREATE INDEX "rate_limit_buckets_expires_at_idx" ON "rate_limit_buckets" ("expires_at");
