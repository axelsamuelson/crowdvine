-- Allow refund outcome values on order_reservations.payment_status.
-- Historical check (049): pending | paid | failed | expired.
-- Full / partial Stripe refunds need distinct statuses so cancelled orders
-- are not left looking paid in admin and revenue-facing reads.

ALTER TABLE order_reservations
  DROP CONSTRAINT IF EXISTS chk_payment_status;

ALTER TABLE order_reservations
  ADD CONSTRAINT chk_payment_status
  CHECK (
    payment_status IS NULL
    OR payment_status IN (
      'pending',
      'paid',
      'failed',
      'expired',
      'refunded',
      'partially_refunded'
    )
  );

COMMENT ON COLUMN order_reservations.payment_status IS
  'pending: awaiting charge; paid: payment completed; failed: charge failed; expired: deadline passed; refunded: full amount refunded; partially_refunded: partial refund applied';
