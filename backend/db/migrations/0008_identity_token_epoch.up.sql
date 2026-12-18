-- 0008_identity_token_epoch: monotonically increasing auth epoch on users.
--
-- Access tokens carry the epoch at issuance; requireAuth rejects tokens whose
-- epoch no longer matches, so credential resets (and future security events)
-- invalidate outstanding access tokens before their TTL expires. Refresh
-- sessions are already revoked explicitly on those events.

ALTER TABLE users
  ADD COLUMN auth_epoch bigint NOT NULL DEFAULT 0;
