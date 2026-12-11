/**
 * Canonical payment_status values for order_reservations.
 * DB check: migrations/049 + 322 (refunded / partially_refunded).
 */
export const ORDER_RESERVATION_PAYMENT_STATUSES = [
  "pending",
  "paid",
  "failed",
  "expired",
  "refunded",
  "partially_refunded",
] as const;

export type OrderReservationPaymentStatus =
  (typeof ORDER_RESERVATION_PAYMENT_STATUSES)[number];

/** True only for a completed, non-refunded charge (revenue / “already paid”). */
export function isPaymentStatusPaid(
  status: string | null | undefined,
): boolean {
  return String(status ?? "").trim().toLowerCase() === "paid";
}

/** Full or partial refund — must not be counted as paid revenue. */
export function isPaymentStatusRefunded(
  status: string | null | undefined,
): boolean {
  const s = String(status ?? "").trim().toLowerCase();
  return s === "refunded" || s === "partially_refunded";
}
