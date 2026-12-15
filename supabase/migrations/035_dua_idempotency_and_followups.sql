-- Idempotent create + follow-up thread support for dua_requests.

ALTER TABLE IF EXISTS dua_requests
  ADD COLUMN IF NOT EXISTS client_request_id TEXT,
  ADD COLUMN IF NOT EXISTS parent_request_id UUID REFERENCES dua_requests(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS thread JSONB DEFAULT '[]'::jsonb;

CREATE UNIQUE INDEX IF NOT EXISTS idx_dua_requests_client_request_id
  ON dua_requests (client_request_id)
  WHERE client_request_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_dua_requests_parent
  ON dua_requests (parent_request_id)
  WHERE parent_request_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_dua_requests_user_created
  ON dua_requests (user_id, created_at DESC);

COMMENT ON COLUMN dua_requests.client_request_id IS
  'Client-generated idempotency key; retries with the same key must not create a second row.';
COMMENT ON COLUMN dua_requests.parent_request_id IS
  'Optional parent when this row continues an earlier answered request.';
COMMENT ON COLUMN dua_requests.thread IS
  'Ordered conversation turns: [{role, text, at}]. role is user|assistant.';
