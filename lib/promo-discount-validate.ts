import {
  calculatePromoDiscountAmountSek,
  type PromoDiscountAppliesTo,
  type PromoDiscountCartItem,
  type PromoDiscountType,
} from "@/lib/discount-codes";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  applyExitDiscountRules,
  lookupExitDiscountLead,
  type ExitDiscountCheckoutContext,
} from "@/lib/exit-discount/validate";
import { normalizeEmail } from "@/lib/exit-discount/eligibility";
import {
  promoDiscountError,
  promoEmailLockError,
  type PromoEmailErrorCode,
} from "@/lib/promo-discount-messages";

export type PromoDiscountPurpose = "normal" | "testkop";

export type PromoValidationSuccess = {
  ok: true;
  discount_code_id: string;
  code: string;
  type: PromoDiscountType;
  value: number;
  applies_to: PromoDiscountAppliesTo;
  purpose: PromoDiscountPurpose;
  description: string | null;
  discount_amount_sek: number;
  final_total_sek: number;
  /** Present when the code is an exit-popup lead. */
  is_exit_discount?: boolean;
  exit_discount_id?: string;
};

export type PromoValidationFailure = {
  ok: false;
  error: string;
  /** Present for email-lock failures so the client can re-render with step titles. */
  error_code?: PromoEmailErrorCode;
};

async function countUsesForEmailLock(opts: {
  sb: SupabaseClient;
  discountCodeId: string;
  userId: string;
  userEmail: string | null | undefined;
}): Promise<{ count: number | null; error: boolean }> {
  const normalized = normalizeEmail(opts.userEmail);
  const profileIds = new Set<string>();
  if (opts.userId) profileIds.add(opts.userId);

  if (normalized) {
    const { data: profiles, error } = await opts.sb
      .from("profiles")
      .select("id")
      .ilike("email", normalized);
    if (error) {
      console.error("[promo] email-lock use count profile lookup:", error);
      return { count: null, error: true };
    }
    for (const p of profiles ?? []) {
      if (p?.id) profileIds.add(String(p.id));
    }
  }

  if (profileIds.size === 0) {
    return { count: 0, error: false };
  }

  const { count, error: countErr } = await opts.sb
    .from("promo_discount_code_uses")
    .select("id", { count: "exact", head: true })
    .eq("discount_code_id", opts.discountCodeId)
    .in("user_id", [...profileIds]);

  if (countErr) {
    console.error("[promo] email-lock use count:", countErr);
    return { count: null, error: true };
  }
  return { count: count ?? 0, error: false };
}

/**
 * Server-side promo validation (same rules as POST /api/discount/validate).
 * Exit codes get extra rules (email bind, wine-only base, stacking, first order).
 * Codes with `email` set are locked to that address (guest-friendly, case-insensitive).
 */
export async function validatePromoDiscountCode(params: {
  sb: SupabaseClient;
  userId: string;
  code: string;
  cart_value_sek: number;
  items: PromoDiscountCartItem[];
  userEmail?: string | null;
  locale?: string | null;
  exitContext?: ExitDiscountCheckoutContext | null;
}): Promise<PromoValidationSuccess | PromoValidationFailure> {
  const locale = params.locale;
  const normalizedCode = params.code.trim().toUpperCase();
  if (!normalizedCode) {
    return { ok: false, error: promoDiscountError("notFound", locale) };
  }

  const selectWithEmail =
    "id, code, type, value, applies_to, purpose, description, max_uses, max_uses_per_user, user_id, email, valid_from, valid_until, active";
  const selectWithoutEmail =
    "id, code, type, value, applies_to, purpose, description, max_uses, max_uses_per_user, user_id, valid_from, valid_until, active";

  let { data: row, error } = await params.sb
    .from("promo_discount_codes")
    .select(selectWithEmail)
    .eq("code", normalizedCode)
    .maybeSingle();

  // Migration 321 may not be applied yet — degrade to pre-email behavior.
  if (
    error &&
    /email|column|schema cache|PGRST204|42703/i.test(
      `${error.code ?? ""} ${error.message ?? ""}`,
    )
  ) {
    const retry = await params.sb
      .from("promo_discount_codes")
      .select(selectWithoutEmail)
      .eq("code", normalizedCode)
      .maybeSingle();
    row = retry.data ? { ...retry.data, email: null } : retry.data;
    error = retry.error;
  }

  if (error) {
    console.error("[promo] lookup error:", error);
    return { ok: false, error: promoDiscountError("validateFailed", locale) };
  }

  if (!row || row.active !== true) {
    return { ok: false, error: promoDiscountError("notFound", locale) };
  }

  const now = Date.now();
  const validFrom = row.valid_from ? new Date(row.valid_from).getTime() : 0;
  const validUntil = row.valid_until
    ? new Date(row.valid_until).getTime()
    : null;

  if (validFrom > now || (validUntil != null && now > validUntil)) {
    return { ok: false, error: promoDiscountError("expired", locale) };
  }

  // Account lock (unchanged): requires matching user_id.
  if (row.user_id && row.user_id !== params.userId) {
    return {
      ok: false,
      error: promoDiscountError("accountMismatch", locale),
    };
  }

  // Email lock: guest-friendly; compare lower(trim(...)) on both sides.
  const lockedEmail = normalizeEmail(
    typeof row.email === "string" ? row.email : null,
  );
  if (lockedEmail) {
    const checkoutEmail = normalizeEmail(params.userEmail);
    if (!checkoutEmail) {
      const emailErr = promoEmailLockError("emailRequired", locale);
      return { ok: false, ...emailErr };
    }
    if (checkoutEmail !== lockedEmail) {
      const emailErr = promoEmailLockError("emailMismatch", locale);
      return { ok: false, ...emailErr };
    }
  }

  if (row.max_uses != null) {
    const { count, error: countErr } = await params.sb
      .from("promo_discount_code_uses")
      .select("id", { count: "exact", head: true })
      .eq("discount_code_id", row.id);
    if (countErr) {
      return { ok: false, error: promoDiscountError("validateFailed", locale) };
    }
    if ((count ?? 0) >= row.max_uses) {
      return {
        ok: false,
        error: promoDiscountError("maxUses", locale),
      };
    }
  }

  if (row.max_uses_per_user != null) {
    if (lockedEmail) {
      const perEmail = await countUsesForEmailLock({
        sb: params.sb,
        discountCodeId: row.id,
        userId: params.userId,
        userEmail: params.userEmail,
      });
      if (perEmail.error) {
        return {
          ok: false,
          error: promoDiscountError("validateFailed", locale),
        };
      }
      if ((perEmail.count ?? 0) >= row.max_uses_per_user) {
        return {
          ok: false,
          error: promoDiscountError("alreadyUsed", locale),
        };
      }
    } else {
      const { count, error: countErr } = await params.sb
        .from("promo_discount_code_uses")
        .select("id", { count: "exact", head: true })
        .eq("discount_code_id", row.id)
        .eq("user_id", params.userId);
      if (countErr) {
        return {
          ok: false,
          error: promoDiscountError("validateFailed", locale),
        };
      }
      if ((count ?? 0) >= row.max_uses_per_user) {
        return {
          ok: false,
          error: promoDiscountError("alreadyUsed", locale),
        };
      }
    }
  }

  const type = row.type as PromoDiscountType;
  const applies_to = row.applies_to as PromoDiscountAppliesTo;
  const purpose: PromoDiscountPurpose =
    row.purpose === "testkop" ? "testkop" : "normal";
  const value = Number(row.value);

  const exitLead = await lookupExitDiscountLead({
    sb: params.sb,
    promoDiscountCodeId: row.id,
    code: normalizedCode,
  });

  if (exitLead) {
    const exitResult = await applyExitDiscountRules({
      sb: params.sb,
      userId: params.userId,
      userEmail: params.userEmail,
      lead: exitLead,
      promo: { type, value },
      items: params.items,
      context: params.exitContext ?? null,
    });
    if (!exitResult.ok) {
      return { ok: false, error: exitResult.error };
    }

    // final_total uses full cart+shipping from caller for display continuity;
    // discount itself is wine-only (eligible lines).
    const final_total_sek = Math.max(
      0,
      params.cart_value_sek - exitResult.discountAmountSek,
    );

    return {
      ok: true,
      discount_code_id: row.id,
      code: String(row.code).toUpperCase(),
      type,
      value,
      applies_to: "item",
      purpose,
      description: typeof row.description === "string" ? row.description : null,
      discount_amount_sek: exitResult.discountAmountSek,
      final_total_sek,
      is_exit_discount: true,
      exit_discount_id: exitResult.exitDiscountId,
    };
  }

  const description =
    typeof row.description === "string" ? row.description : null;
  const discount_amount_sek = calculatePromoDiscountAmountSek({
    type,
    value,
    applies_to,
    cart_value_sek: params.cart_value_sek,
    items: params.items,
    description,
  });
  const final_total_sek = Math.max(
    0,
    params.cart_value_sek - discount_amount_sek,
  );

  return {
    ok: true,
    discount_code_id: row.id,
    code: String(row.code).toUpperCase(),
    type,
    value,
    applies_to,
    purpose,
    description,
    discount_amount_sek,
    final_total_sek,
  };
}
