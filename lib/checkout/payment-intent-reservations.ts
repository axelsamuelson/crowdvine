/**
 * Resolve every order_reservations row that belongs to one Stripe PaymentIntent.
 * Multi-producer B2C checkout creates one reservation per producer but a single PI.
 */

import type { SupabaseClient } from "@supabase/supabase-js";

export type PaymentIntentReservationRef = {
  id: string;
  checkout_group_id: string | null;
  payment_status: string | null;
  total_sek: number | null;
  user_id: string | null;
  pallet_id: string | null;
  is_test_purchase: boolean | null;
};

function trimMeta(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const t = value.trim();
  return t.length > 0 ? t : null;
}

function asReservationRows(data: unknown): Array<{
  id?: unknown;
  checkout_group_id?: unknown;
}> {
  if (Array.isArray(data)) {
    return data.filter(
      (row): row is { id?: unknown; checkout_group_id?: unknown } =>
        Boolean(row) && typeof row === "object",
    );
  }
  if (data && typeof data === "object") {
    return [data as { id?: unknown; checkout_group_id?: unknown }];
  }
  return [];
}

/**
 * Collect reservation ids tied to a PaymentIntent via:
 * - metadata.reservation_id (+ that row's checkout_group_id siblings)
 * - metadata.checkout_group_id
 * - existing payment_intent_id matches
 */
export async function resolveReservationIdsForPaymentIntent(
  sb: SupabaseClient,
  opts: {
    paymentIntentId: string;
    metadata?: Record<string, string | undefined> | null;
  },
): Promise<string[]> {
  const piId = String(opts.paymentIntentId || "").trim();
  if (!piId) return [];

  const ids = new Set<string>();
  const groupIds = new Set<string>();

  const metaReservationId = trimMeta(opts.metadata?.reservation_id);
  const metaCheckoutGroupId = trimMeta(opts.metadata?.checkout_group_id);
  if (metaReservationId) ids.add(metaReservationId);
  if (metaCheckoutGroupId) groupIds.add(metaCheckoutGroupId);

  const { data: byPi, error: byPiErr } = await sb
    .from("order_reservations")
    .select("id, checkout_group_id")
    .eq("payment_intent_id", piId);
  if (byPiErr) {
    console.warn(
      "[payment-intent-reservations] lookup by payment_intent_id:",
      byPiErr.message,
    );
  } else {
    for (const row of asReservationRows(byPi)) {
      if (typeof row.id === "string" && row.id.trim()) ids.add(row.id.trim());
      if (typeof row.checkout_group_id === "string" && row.checkout_group_id.trim()) {
        groupIds.add(row.checkout_group_id.trim());
      }
    }
  }

  if (metaReservationId) {
    const { data: primary, error: primaryErr } = await sb
      .from("order_reservations")
      .select("id, checkout_group_id")
      .eq("id", metaReservationId)
      .maybeSingle();
    if (primaryErr) {
      console.warn(
        "[payment-intent-reservations] lookup by metadata reservation_id:",
        primaryErr.message,
      );
    } else if (
      primary &&
      typeof primary.checkout_group_id === "string" &&
      primary.checkout_group_id.trim()
    ) {
      groupIds.add(primary.checkout_group_id.trim());
    }
  }

  for (const groupId of groupIds) {
    const { data: groupRows, error: groupErr } = await sb
      .from("order_reservations")
      .select("id")
      .eq("checkout_group_id", groupId);
    if (groupErr) {
      console.warn(
        "[payment-intent-reservations] lookup by checkout_group_id:",
        groupErr.message,
      );
      continue;
    }
    for (const row of asReservationRows(groupRows)) {
      if (typeof row.id === "string" && row.id.trim()) ids.add(row.id.trim());
    }
  }

  return [...ids];
}

export async function loadReservationsByIds(
  sb: SupabaseClient,
  reservationIds: string[],
): Promise<PaymentIntentReservationRef[]> {
  const ids = reservationIds
    .map((id) => String(id || "").trim())
    .filter((id) => id.length > 0);
  if (ids.length === 0) return [];

  const { data, error } = await sb
    .from("order_reservations")
    .select(
      "id, checkout_group_id, payment_status, total_sek, user_id, pallet_id, is_test_purchase",
    )
    .in("id", ids);
  if (error) {
    console.warn(
      "[payment-intent-reservations] loadReservationsByIds:",
      error.message,
    );
    return [];
  }

  return (data ?? [])
    .filter((row): row is { id: string } & Record<string, unknown> =>
      Boolean(row && typeof row.id === "string" && row.id.trim()),
    )
    .map((row) => ({
      id: String(row.id),
      checkout_group_id:
        typeof row.checkout_group_id === "string" ? row.checkout_group_id : null,
      payment_status:
        typeof row.payment_status === "string" ? row.payment_status : null,
      total_sek:
        row.total_sek != null && Number.isFinite(Number(row.total_sek))
          ? Number(row.total_sek)
          : null,
      user_id: typeof row.user_id === "string" ? row.user_id : null,
      pallet_id: typeof row.pallet_id === "string" ? row.pallet_id : null,
      is_test_purchase:
        typeof row.is_test_purchase === "boolean" ? row.is_test_purchase : null,
    }));
}

/** True when payment_status is already paid (idempotent skip for side effects). */
export function reservationAlreadyPaid(
  row: Pick<PaymentIntentReservationRef, "payment_status">,
): boolean {
  return String(row.payment_status || "").toLowerCase() === "paid";
}
