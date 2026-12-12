-- Multi-producer checkout uses one Stripe PaymentIntent for several
-- order_reservations (one row per producer). Migration 138 enforced a unique
-- partial index so only the primary row could store payment_intent_id; siblings
-- were left NULL and webhooks/ops only saw the first order.
--
-- Drop the unique constraint and keep a non-unique lookup index. Idempotent
-- confirm still uses early find-by-payment_intent_id + idempotency_key; direct_box
-- unique-at-insert is no longer the concurrency backstop for shared PIs.

DROP INDEX IF EXISTS idx_order_reservations_payment_intent_id_unique;

CREATE INDEX IF NOT EXISTS idx_order_reservations_payment_intent_id
  ON order_reservations (payment_intent_id)
  WHERE payment_intent_id IS NOT NULL;

COMMENT ON INDEX idx_order_reservations_payment_intent_id IS
  'Lookup: order_reservations sharing one Stripe payment_intent_id (multi-producer checkout). Not unique.';
