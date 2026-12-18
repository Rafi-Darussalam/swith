-- US505: support requester-owned Free Request history ordering.
-- This additive index is safe for existing rows and leaves request state intact.
CREATE INDEX "idx_free_requests_requester_created_id_desc"
  ON "free_requests" ("requester_user_id", "created_at" DESC, "id" DESC);
