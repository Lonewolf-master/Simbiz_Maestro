-- 0025_phone_digits_lookup: find an account by the digits of its phone number.
--
-- Phone numbers are stored as typed ("+237 6 12 34 56 78"). Password reset
-- over WhatsApp (DEC-0051) matches the number a person types against the
-- digits of the stored number, so spacing and punctuation do not matter.
-- The query works without this index; the index keeps it fast.

CREATE INDEX users_phone_digits_idx
  ON users ((regexp_replace(phone, '[^0-9]', '', 'g')))
  WHERE phone IS NOT NULL AND deleted_at IS NULL;
