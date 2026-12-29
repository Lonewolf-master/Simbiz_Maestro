-- Revert 0024_google_sign_in. Accounts created with Google keep working only if
-- they set a password first (their password hash is NULL).
DROP TABLE IF EXISTS google_signup_challenges;
DROP TABLE IF EXISTS auth_identities;
