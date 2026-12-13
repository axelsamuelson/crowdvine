import type { EventCategory, EventType } from "./event-tracker";

export type TrackedEventSource = "client" | "server";

export type TrackedEventCatalogEntry = {
  eventType: EventType;
  category: EventCategory;
  description: string;
  sources: TrackedEventSource[];
};

/**
 * Every value in EventType must appear exactly once.
 */
export const TRACKED_USER_EVENTS_CATALOG: TrackedEventCatalogEntry[] = [
  // auth
  {
    eventType: "access_request_submitted",
    category: "auth",
    description:
      "Visitor submitted the access request form (email gate / waitlist).",
    sources: ["client"],
  },
  {
    eventType: "access_approved",
    category: "auth",
    description: "Access was approved (e.g. after invitation / code flow).",
    sources: ["client"],
  },
  {
    eventType: "access_denied",
    category: "auth",
    description: "Access denied or rejected (reserved for future use).",
    sources: ["client"],
  },
  {
    eventType: "user_first_login",
    category: "auth",
    description: "First successful login for the account.",
    sources: ["client"],
  },
  {
    eventType: "user_login",
    category: "auth",
    description: "Subsequent logins (reserved / use when wired).",
    sources: ["client"],
  },
  {
    eventType: "user_logout",
    category: "auth",
    description: "User logged out (reserved / use when wired).",
    sources: ["client"],
  },
  {
    eventType: "auth_email_step_shown",
    category: "auth",
    description:
      "E-post/OTP-vägg visades i checkout (eller /signup). Metadata: source (checkout|direct), wall_reason (existing_account|login_required). Once per analytics session (sessionStorage); Strict Mode safe. Not for silent guest ensure-session. Legacy: signup_started.",
    sources: ["client"],
  },
  {
    eventType: "auth_email_step_completed",
    category: "auth",
    description:
      "Magic-link/OTP lyckades efter email-steget. Metadata: source (checkout|checkout_otp|checkout_magic_link|magic_link|…); B2B inquiry OTP uses b2b_inquiry_otp (no checkout pairing cookies). wall_reason matching shown when known. Server insert uses validated client analytics_session_id (session_<ms>_<alnum>) when provided. Legacy: signup_completed. Silent guest → auth_silent_guest_account_created.",
    sources: ["server", "client"],
  },
  {
    eventType: "auth_email_step_abandoned",
    category: "auth",
    description:
      "Checkout e-poststeg lämnades efter att e-post angetts utan slutförd inloggning. Legacy: signup_abandoned.",
    sources: ["client"],
  },
  {
    eventType: "auth_email_link_sent",
    category: "auth",
    description:
      "Användaren skickade magic link/OTP i checkout. Metadata: source, optional email_domain (never full email / PII).",
    sources: ["client"],
  },
  {
    eventType: "auth_silent_guest_account_created",
    category: "auth",
    description:
      "Open-platform ensure-session created/auto-signed a new guest account without showing the OTP wall. Metadata: source=checkout_silent_guest. Not an email-step completion — do not pair with auth_email_step_shown.",
    sources: ["server"],
  },
  // invitation
  {
    eventType: "invitation_link_opened",
    category: "invitation",
    description:
      "User landed on an invitation URL (/i, /ib, /p with code, or invite-signup with ?invite=).",
    sources: ["client"],
  },
  {
    eventType: "invitation_signup_started",
    category: "invitation",
    description:
      "User began the invitation signup form (first field interaction).",
    sources: ["client"],
  },
  {
    eventType: "invitation_signup_completed",
    category: "invitation",
    description: "Account successfully created via invitation redeem API.",
    sources: ["server"],
  },
  {
    eventType: "invitation_code_invalid",
    category: "invitation",
    description:
      "Invitation validation failed (wrong code, inactive, already used, etc.). Metadata includes reason.",
    sources: ["client", "server"],
  },
  {
    eventType: "invitation_code_expired",
    category: "invitation",
    description: "Invitation code past expires_at.",
    sources: ["client", "server"],
  },
  {
    eventType: "invitation_generated",
    category: "invitation",
    description: "Member generated a new invitation code (API).",
    sources: ["server"],
  },
  {
    eventType: "invitation_shared",
    category: "invitation",
    description: "User copied an invite link from the profile invite page.",
    sources: ["client"],
  },
  // navigation
  {
    eventType: "page_view",
    category: "navigation",
    description:
      "Generic page view via trackPageView(). Client metadata includes is_returning_visitor / is_new_visitor / visitor_status — sticky for the whole analytics session_id (false on the visitor's first session; true on later sessions). Not derived from analytics_session_facts.",
    sources: ["client"],
  },
  {
    eventType: "producer_viewed",
    category: "navigation",
    description:
      "Shop PLP with producer filter(s) from URL (multi-producer browse).",
    sources: ["client"],
  },
  {
    eventType: "product_list_viewed",
    category: "navigation",
    description:
      "Product list / collection view with context metadata. Also fired once per page view on /vin/naturvin-lada (source=producer_box, list_id/collectionHandle=naturvin-lada); included in shop snapshot PLP/producer views (migration 320).",
    sources: ["client"],
  },
  {
    eventType: "product_viewed",
    category: "navigation",
    description: "Product detail page (PDP) view.",
    sources: ["client"],
  },
  {
    eventType: "price_viewed",
    category: "navigation",
    description:
      "Price became visible in viewport (list card or product page). Metadata: productId, source (list|product|guide), list_price.",
    sources: ["client"],
  },
  {
    eventType: "pallet_status_viewed",
    category: "navigation",
    description:
      "Pallet fill/status bar became visible. Metadata: fill_percent, bottles_remaining, is_ready_to_ship; checkout also sends fill_count, capacity, pallet_id.",
    sources: ["client"],
  },
  {
    eventType: "filter_used",
    category: "navigation",
    description:
      "Shop sidebar filters applied (color, grape, source, producer).",
    sources: ["client"],
  },
  {
    eventType: "producer_boxes_cta_clicked",
    category: "navigation",
    description:
      "Click on Se vinlådor / See wine boxes CTA. Metadata: source (e.g. mobile_filter_sheet).",
    sources: ["client"],
  },
  {
    eventType: "collection_viewed",
    category: "navigation",
    description: "User viewed a specific collection PLP (non-root handle).",
    sources: ["client"],
  },
  {
    eventType: "invite_shop_viewed",
    category: "navigation",
    description:
      "B2B invite landing showed the inline product grid (Invite wines section).",
    sources: ["client"],
  },
  // search
  {
    eventType: "search_submitted",
    category: "search",
    description: "Shop search executed (?q present on PLP load).",
    sources: ["client"],
  },
  {
    eventType: "search_result_clicked",
    category: "search",
    description: "User opened a product from PLP while a search query was active.",
    sources: ["client"],
  },
  {
    eventType: "guide_filter",
    category: "navigation",
    description: "Guides hub section filter applied (client-side, no URL param).",
    sources: ["client"],
  },
  // cart
  {
    eventType: "add_to_cart",
    category: "cart",
    description:
      "Reserve / add-to-cart click. Metadata.source: list | product | guide | producer_box (also legacy pdp_case / b2b). Producer boxes emit one event per wine line (list_id, box_id; value/total_value from list_price×qty, same as PDP price). Consumers that count ATC rows (add_to_cart_count, data-quality last14Days) therefore get N events for an N-wine box; session funnel still counts once (BOOL_OR). Box buyers do not get product_viewed from the box page alone, so the V2 PDP step stays 0 for that path. Aggregators read top-level productId/quantity/price only.",
    sources: ["client"],
  },
  {
    eventType: "add_to_cart_failed",
    category: "cart",
    description:
      "Add-to-cart request failed. Metadata.reason: http_error | network_error | empty_cart | unknown; optional productId, source, http_status. No PII.",
    sources: ["client"],
  },
  {
    eventType: "remove_from_cart",
    category: "cart",
    description: "Line item removed from cart (quantity set to 0 / delete).",
    sources: ["client"],
  },
  {
    eventType: "cart_opened",
    category: "cart",
    description: "Cart drawer opened (manual or after add-to-cart auto-open).",
    sources: ["client"],
  },
  // validation
  {
    eventType: "cart_validation_shown",
    category: "validation",
    description: "Cart validation UI surfaced (reserved).",
    sources: ["client"],
  },
  {
    eventType: "cart_validation_passed",
    category: "validation",
    description:
      "Cart passed minimum rules (B2C: ≥6 bottles total; B2B: qty ≥1 per line).",
    sources: ["client"],
  },
  {
    eventType: "cart_validation_failed",
    category: "validation",
    description:
      "Cart failed 6-bottle (or similar) rules. Metadata: required_quantity, needed_total, invalid_count.",
    sources: ["client"],
  },
  {
    eventType: "sticky_atc_shown",
    category: "cart",
    description:
      "Mobile PDP sticky buy bar became visible after the main CTA left the viewport. Metadata: main_cta_hidden (bool), scroll_depth (0–1), viewport (e.g. mobile:390), wine_id. No PII.",
    sources: ["client"],
  },
  {
    eventType: "sticky_atc_clicked",
    category: "cart",
    description:
      "User tapped Köp on the mobile PDP sticky buy bar (same action as main CTA). Metadata: main_cta_hidden (bool), scroll_depth (0–1), viewport (e.g. mobile:390), wine_id. No PII.",
    sources: ["client"],
  },
  {
    eventType: "six_pack_rule_viewed",
    category: "engagement",
    description:
      "Six-bottle minimum rule copy was shown (dedupe once per tab session per surface). Metadata: surface one of pdp_info | first_add | cart; pdp_info also sends productId. No PII.",
    sources: ["client"],
  },
  {
    eventType: "six_pack_source_clicked",
    category: "engagement",
    description:
      "PDP six-pack source name link clicked (alternative A). Metadata: surface=pdp_info, source_type (producer|wholesaler), locale, productId. keepalive on navigate. Never company/wholesaler names or labels. No PII.",
    sources: ["client"],
  },
  {
    eventType: "pdp_price_line_viewed",
    category: "engagement",
    description:
      "PDP buy-column price area entered viewport (once per product+locale per tab session). Metadata: locale, productId. No PII.",
    sources: ["client"],
  },
  {
    eventType: "pdp_section_opened",
    category: "engagement",
    description:
      "PDP collapsible section opened (once per section+product per tab session). Metadata: section (price_breakdown|delivery|mix), row (box_of_6|delivery|mix), productId. No PII.",
    sources: ["client"],
  },
  {
    eventType: "faq_link_clicked",
    category: "engagement",
    description:
      "Link to FAQ clicked. Metadata: surface (pdp|checkout|footer|guide_hemleverans), locale. No PII.",
    sources: ["client"],
  },
  {
    eventType: "pdp_reco_view",
    category: "navigation",
    description:
      "PDP recommendation section ≥50% visible (once per section+surface per page view). Metadata: section (more_from_producer|similar), surface (sibling_list|carousel), item_count, productId (source wine). No PII.",
    sources: ["client"],
  },
  {
    eventType: "pdp_reco_click",
    category: "navigation",
    description:
      "PDP recommendation card click. Metadata: section (more_from_producer|similar), surface (sibling_list|carousel), clickedProductId, position (0-based), productId (source wine). No PII.",
    sources: ["client"],
  },
  {
    eventType: "pdp_delivery_info_click",
    category: "engagement",
    description:
      "PDP delivery-info, case-mode, or boxes-howto click. Metadata: element (seller|withdrawal|shared_pallet|direct_box|home_delivery_guide|min_six|case_same|case_mixed|boxes_howto), productId. No PII.",
    sources: ["client"],
  },
  {
    eventType: "pdp_price_click",
    category: "engagement",
    description:
      "PDP price or price-info control clicked. Metadata: element (price|price_info_icon), productId. No PII.",
    sources: ["client"],
  },
  // checkout
  {
    eventType: "checkout_started",
    category: "checkout",
    description: "Checkout / payment setup flow started.",
    sources: ["client", "server"],
  },
  {
    eventType: "checkout_completed",
    category: "checkout",
    description:
      "Payment captured successfully (server: checkout confirm payment_intent or Stripe webhook). Uses validated client analytics session_id (session_<ms>_<alnum>) when present on the reservation / PI metadata; otherwise server_<uuid>.",
    sources: ["server"],
  },
  {
    eventType: "reservation_completed",
    category: "checkout",
    description:
      "Reservation created (server: checkout confirm). May be paid or pending setup_intent — see metadata.payment_status.",
    sources: ["server"],
  },
  {
    eventType: "checkout_abandoned",
    category: "checkout",
    description:
      "Real exit only (pagehide / visibility_hidden) — not on step render. Once per session+step. Skipped when cart empty or after reservation_completed. Metadata: step (cart|delivery|terms|payment|confirm only), trigger, abandon_reason, field-filled booleans + postal_prefix (3 digits). Distinct from checkout_step_viewed.",
    sources: ["client"],
  },
  {
    eventType: "payment_failed",
    category: "checkout",
    description:
      "Payment failed. Same CRO envelope as checkout_error (event_name=payment_failed). Wired via trackPaymentFailed helper when connected.",
    sources: ["client"],
  },
  {
    eventType: "checkout_step_viewed",
    category: "checkout",
    description:
      "Ett kassasteg visades (metadata.step: postal | delivery | age_terms | payment). En gång per steg och besök, efter checkout_started. Card-step (payment) also includes link_enabled (boolean) for shared-pallet Stripe Link policy.",
    sources: ["client"],
  },
  {
    eventType: "checkout_step_completed",
    category: "checkout",
    description:
      "Ett kassasteg blev klart (metadata.step). En gång per steg och besök. Card-step (payment) also includes link_enabled (boolean).",
    sources: ["client"],
  },
  {
    eventType: "checkout_step_blocked",
    category: "checkout",
    description:
      "Shopper tried to advance a locked checkout step (Fortsätt / locked step / blocked CTA). Metadata: step (postal|delivery|age_terms|payment), reason (short code e.g. missing_phone, quote_missing, quote_stale, auth_required). Deduped once per checkout session+step+reason. Never PII. Not emitted on passive field status.",
    sources: ["client"],
  },
  {
    eventType: "shipping_quote_failed",
    category: "checkout",
    description:
      "Fraktpris/carrier-quote kunde inte beräknas. Client quote UI: delivery_type + reason (quote_error|quote_timeout|auth_required|…). Instabee/Budbee outbound at confirm (stage=confirm): reason incomplete|error|empty, provider, fallback_used (derived — true when checkout continues without usable outbound), postal_prefix (3 digits), cart_value (=expectedFinalSek / same as reservation_completed), checkout_group_id, optional quote_id/quote_status/error_code (e.g. RATE_EXPIRED). Aggregate by quote_id when present; else one event per confirm attempt. Never full address/PII. Guest 401 before session is auth_required (not quote_error).",
    sources: ["client", "server"],
  },
  {
    eventType: "shipping_preview_failed",
    category: "checkout",
    description:
      "Public /api/checkout/shipping-preview could not show a price (E9). Metadata: delivery_type (shared_pallet|direct_box|all), reason (preview_error|preview_timeout|rate_missing|invalid_request|unknown). Deduped once per analytics session+reason. Never postal codes, addresses, or free text. Not emitted on AbortError.",
    sources: ["client"],
  },
  {
    eventType: "checkout_error",
    category: "checkout",
    description:
      "User-visible checkout/validation error. Prefer CRO envelope in event_metadata via lib/analytics/checkout-errors.ts: error_code, message, wine_ids, producer_ids, postal_prefix (3 digits only), step (cart|delivery|terms|payment|confirm), session_id, user_id, visitor_id, is_internal. Legacy field/code still used by older emitCheckoutError calls.",
    sources: ["client"],
  },
  {
    eventType: "delivery_ineligible",
    category: "checkout",
    description:
      "Besökarens marknad kan inte checka ut. Metadata: country, reason.",
    sources: ["client"],
  },
  {
    eventType: "checkout_postal_started",
    category: "checkout",
    description:
      "Besökaren började skriva postnummer i checkout (första tecknet). Metadata: postal_prefix (first 3 digits when available), digits, complete — never full postcode.",
    sources: ["client"],
  },
  {
    eventType: "checkout_delivery_captured",
    category: "checkout",
    description:
      "Leverans-/kontaktfält kompletta (privacy-safe flags only: has_full_name, has_email, etc. — never raw PII).",
    sources: ["client"],
  },
  {
    eventType: "checkout_zone_error",
    category: "checkout",
    description:
      "Leveranszon kunde inte matchas (NO_DELIVERY_ZONE / UNSUPPORTED_COUNTRY). Metadata: zoneError, postal_prefix (first 3 digits), country_code, available_fulfillment_channels. postal_out_of_zone (checkout_error code) only when no channel remains.",
    sources: ["client"],
  },
  {
    eventType: "checkout_stripe_confirm_failed",
    category: "checkout",
    description:
      "Kort-/betalningsfel vid Stripe confirmation (deklinetsvar). Metadata: intentStatus, code, type, decline_code, paymentMode.",
    sources: ["client"],
  },
  {
    eventType: "checkout_confirm_failed",
    category: "checkout",
    description:
      "POST /api/checkout/confirm misslyckades (HTTP/nätverk). Inte Stripe-kortnekat. Legacy: payment_failed.",
    sources: ["client"],
  },
  {
    eventType: "checkout_login_wall_shown",
    category: "checkout",
    description:
      "Login / magic-link wall shown mid-checkout (anonymous user must authenticate before payment).",
    sources: ["client"],
  },
  {
    eventType: "checkout_membership_wall_shown",
    category: "checkout",
    description:
      "Membership / access gate shown that blocks checkout progress.",
    sources: ["client"],
  },
  {
    eventType: "age_confirmation_shown",
    category: "checkout",
    description:
      "Födelsedatum/åldersbekräftelse visades i checkout. Legacy: age_verification_shown.",
    sources: ["client"],
  },
  {
    eventType: "age_confirmed",
    category: "checkout",
    description:
      "Användaren bekräftade ålder (giltigt födelsedatum). Metadata: has_date_of_birth=true, required_age — never raw DOB. Legacy: age_verification_passed.",
    sources: ["client"],
  },
  {
    eventType: "age_confirmation_failed",
    category: "checkout",
    description:
      "Åldersbekräftelse underkänd. Metadata: required_age, code — never raw DOB. Legacy: age_verification_failed.",
    sources: ["client"],
  },
  {
    eventType: "terms_accepted",
    category: "checkout",
    description: "User accepted köpvillkor at checkout.",
    sources: ["client"],
  },
  {
    eventType: "producer_reservation_approved",
    category: "checkout",
    description:
      "Producer (or admin acting as producer) approved a reservation. Metadata: reservation_id, status.",
    sources: ["server"],
  },
  {
    eventType: "producer_reservation_rejected",
    category: "checkout",
    description:
      "Producer rejected/declined a reservation. Metadata: reservation_id, status.",
    sources: ["server"],
  },
  // engagement
  {
    eventType: "why_modal_opened",
    category: "engagement",
    description: "“Why six bottles” help opened from cart header.",
    sources: ["client"],
  },
  {
    eventType: "welcome_shown",
    category: "engagement",
    description:
      "Welcome modal opened once after first login/signup (flag-gated).",
    sources: ["client"],
  },
  {
    eventType: "welcome_step_viewed",
    category: "engagement",
    description: "Welcome modal step became visible. Metadata: step (1–3).",
    sources: ["client"],
  },
  {
    eventType: "welcome_dismissed",
    category: "engagement",
    description:
      "Welcome modal closed via Stäng/Hoppa över. Metadata: step, method (close|skip).",
    sources: ["client"],
  },
  {
    eventType: "welcome_cta_clicked",
    category: "engagement",
    description:
      "Welcome modal final CTA (Se vinerna / See the wines) clicked.",
    sources: ["client"],
  },
  {
    eventType: "scroll_depth",
    category: "engagement",
    description: "Scroll depth milestone (25/50/75/100) on PDP / how-it-works.",
    sources: ["client"],
  },
  {
    eventType: "session_engaged",
    category: "engagement",
    description:
      "One human signal per session: first of scroll > 25%, click, keydown, or 10s continuously visible. Metadata.trigger is which one fired.",
    sources: ["client"],
  },
  {
    eventType: "time_on_page",
    category: "engagement",
    description: "Time on page / dwell on PDP / how-it-works.",
    sources: ["client"],
  },
  {
    eventType: "modal_opened",
    category: "engagement",
    description: "Generic modal opened (reserved).",
    sources: ["client"],
  },
  {
    eventType: "modal_closed",
    category: "engagement",
    description: "Generic modal closed (reserved).",
    sources: ["client"],
  },
  {
    eventType: "video_played",
    category: "engagement",
    description: "Video engagement (reserved / wire when PDP has video).",
    sources: ["client"],
  },
  {
    eventType: "image_zoomed",
    category: "engagement",
    description: "User clicked to enlarge PDP gallery image.",
    sources: ["client"],
  },
  {
    eventType: "tasting_flow_opened",
    category: "engagement",
    description: "User opened a tasting session page (/tasting/[code]).",
    sources: ["client"],
  },
  // account
  {
    eventType: "profile_updated",
    category: "account",
    description: "Profile saved successfully from profile or edit page.",
    sources: ["client"],
  },
  {
    eventType: "membership_tier_viewed",
    category: "account",
    description: "Profile loaded with membership data (tier visible).",
    sources: ["client"],
  },
  {
    eventType: "notification_settings_changed",
    category: "account",
    description: "Notification preferences changed (reserved / wire when UI exists).",
    sources: ["client"],
  },
  // b2b (Dirty Wine) — funnel events from #113; inquiry mode wires started/submitted
  {
    eventType: "b2b_contact_clicked",
    category: "b2b",
    description:
      "Click on a contact CTA (mailto/tel/contact link) on dirtywine.se. Metadata: cta, page, product_id?.",
    sources: ["client"],
  },
  {
    eventType: "b2b_inquiry_started",
    category: "b2b",
    description:
      "Visitor opened the Dirty Wine order-inquiry flow (DIRTYWINE_CHECKOUT_MODE). Metadata: page, product_id?, source?. No PII.",
    sources: ["client"],
  },
  {
    eventType: "b2b_inquiry_submitted",
    category: "b2b",
    description:
      "Dirty Wine order-inquiry submitted (conversion). Wired by DIRTYWINE_CHECKOUT_MODE checkout replacement. No PII in metadata.",
    sources: ["server", "client"],
  },
  {
    eventType: "b2b_tasting_requested",
    category: "b2b",
    description:
      "Admin registered a Dirty Wine tasting (wine_tasting_sessions). Metadata: recipient_id?, wines[], bottles.",
    sources: ["server"],
  },
  {
    eventType: "b2b_quote_sent",
    category: "b2b",
    description:
      "Admin issued a B2B invoice/quote. Metadata: recipient_id, wines[], bottles, amount_sek.",
    sources: ["server"],
  },
  {
    eventType: "b2b_order_created",
    category: "b2b",
    description:
      "Row inserted into dirty_wine_orders or invoices. Metadata: order_id?, invoice_id?, order_type, bottles, amount_sek, recipient_id?, is_first_order.",
    sources: ["server"],
  },
];

type ListedEventTypes =
  (typeof TRACKED_USER_EVENTS_CATALOG)[number]["eventType"];

type _EnsureAllEventTypesAreListed = Exclude<
  EventType,
  ListedEventTypes
> extends never
  ? true
  : never;

const _catalogComplete: _EnsureAllEventTypesAreListed = true;
void _catalogComplete;

export const TRACKED_EVENTS_CATEGORY_ORDER: EventCategory[] = [
  "auth",
  "invitation",
  "navigation",
  "search",
  "cart",
  "validation",
  "checkout",
  "engagement",
  "account",
  "b2b",
];

export const TRACKED_EVENTS_CATEGORY_LABEL: Record<EventCategory, string> = {
  auth: "Access & authentication",
  invitation: "Invitations",
  navigation: "Navigation",
  search: "Search",
  cart: "Cart",
  validation: "Cart validation",
  checkout: "Checkout",
  engagement: "Engagement",
  account: "Account",
  b2b: "B2B (Dirty Wine)",
};

export function groupTrackedEventsByCategory(): Map<
  EventCategory,
  TrackedEventCatalogEntry[]
> {
  const map = new Map<EventCategory, TrackedEventCatalogEntry[]>();
  for (const cat of TRACKED_EVENTS_CATEGORY_ORDER) {
    map.set(cat, []);
  }
  for (const row of TRACKED_USER_EVENTS_CATALOG) {
    map.get(row.category)!.push(row);
  }
  for (const rows of map.values()) {
    rows.sort((a, b) => a.eventType.localeCompare(b.eventType));
  }
  return map;
}
