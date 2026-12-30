-- Expand-only keyed substring search index for encrypted Booker and participant names.
-- Search tokens are derived PII: never store plaintext grams or the HMAC key in PostgreSQL.
CREATE TABLE booker_name_search_tokens (
  subject_id UUID NOT NULL REFERENCES bookers(id) ON DELETE CASCADE,
  key_version VARCHAR(8) NOT NULL,
  gram_size SMALLINT NOT NULL,
  token_hash BYTEA NOT NULL,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT clock_timestamp(),
  CONSTRAINT booker_name_search_tokens_key_version_check
    CHECK (key_version IN ('v1', 'v2')),
  CONSTRAINT booker_name_search_tokens_gram_size_check
    CHECK (gram_size = 3),
  CONSTRAINT booker_name_search_tokens_hash_length_check
    CHECK (octet_length(token_hash) = 32),
  CONSTRAINT booker_name_search_tokens_subject_token_key
    UNIQUE (subject_id, key_version, gram_size, token_hash)
);

CREATE INDEX booker_name_search_tokens_lookup_idx
  ON booker_name_search_tokens (key_version, gram_size, token_hash, subject_id);

CREATE TABLE participant_name_search_tokens (
  subject_id UUID NOT NULL REFERENCES booking_participants(id) ON DELETE CASCADE,
  key_version VARCHAR(8) NOT NULL,
  gram_size SMALLINT NOT NULL,
  token_hash BYTEA NOT NULL,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT clock_timestamp(),
  CONSTRAINT participant_name_search_tokens_key_version_check
    CHECK (key_version IN ('v1', 'v2')),
  CONSTRAINT participant_name_search_tokens_gram_size_check
    CHECK (gram_size = 3),
  CONSTRAINT participant_name_search_tokens_hash_length_check
    CHECK (octet_length(token_hash) = 32),
  CONSTRAINT participant_name_search_tokens_subject_token_key
    UNIQUE (subject_id, key_version, gram_size, token_hash)
);

CREATE INDEX participant_name_search_tokens_lookup_idx
  ON participant_name_search_tokens (key_version, gram_size, token_hash, subject_id);

COMMENT ON TABLE booker_name_search_tokens IS
  'Derived PII: keyed HMAC-SHA-256 distinct 3-gram tokens for encrypted Booker names; key material remains outside the database.';
COMMENT ON TABLE participant_name_search_tokens IS
  'Derived PII: keyed HMAC-SHA-256 distinct 3-gram tokens for encrypted participant names; key material remains outside the database.';
