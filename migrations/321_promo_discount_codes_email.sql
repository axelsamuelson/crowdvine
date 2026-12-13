-- Allow promo codes to be locked to an email address (guest checkout)
-- instead of (or in addition to) a profiles user_id.
-- Comparison in app code is case-insensitive + trimmed (lower(trim(...))).
-- Do NOT run against prod until Axel approves; Hugo applies thereafter.

ALTER TABLE promo_discount_codes
  ADD COLUMN IF NOT EXISTS email text;

COMMENT ON COLUMN promo_discount_codes.email IS
  'Optional email lock for guest checkout. Matched case-insensitively with trim; null = not email-locked.';

-- Expression index for lookups / admin filters on normalized email.
CREATE INDEX IF NOT EXISTS idx_promo_discount_codes_email_normalized
  ON promo_discount_codes (lower(trim(email)))
  WHERE email IS NOT NULL;
