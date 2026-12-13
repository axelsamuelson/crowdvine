/**
 * Canonical analytics event_type names + backward-compat aliases.
 *
 * Emit only canonical names going forward. When reading historical
 * user_events rows, run canonicalizeEventType() so old and new collapse.
 */

/** Legacy event_type → canonical event_type */
export const LEGACY_EVENT_TYPE_ALIASES: Readonly<Record<string, string>> = {
  signup_started: "auth_email_step_shown",
  signup_completed: "auth_email_step_completed",
  signup_abandoned: "auth_email_step_abandoned",
  payment_failed: "checkout_confirm_failed",
  age_verification_shown: "age_confirmation_shown",
  age_verification_passed: "age_confirmed",
  age_verification_failed: "age_confirmation_failed",
};

/** All known spellings (legacy + canonical) for a canonical type — for SQL `.in()` filters. */
export function eventTypeQueryVariants(canonical: string): string[] {
  const variants = new Set<string>([canonical]);
  for (const [legacy, canon] of Object.entries(LEGACY_EVENT_TYPE_ALIASES)) {
    if (canon === canonical) variants.add(legacy);
  }
  return [...variants];
}

export function canonicalizeEventType(raw: string): string {
  return LEGACY_EVENT_TYPE_ALIASES[raw] ?? raw;
}

/** Swedish labels for admin analytics timelines (canonical or legacy). */
const EVENT_TYPE_LABELS_SV: Readonly<Record<string, string>> = {
  auth_email_step_shown: "Inloggningssteg visat (e-post)",
  auth_email_step_completed: "Inloggning via e-post klar",
  auth_email_step_abandoned: "Inloggningssteg övergivet",
  auth_email_link_sent: "Inloggningslänk skickad",
  auth_silent_guest_account_created: "Tyst gästkonto skapat (utan OTP-vägg)",
  checkout_postal_started: "Började fylla i postnummer",
  checkout_delivery_captured: "Leveransuppgifter sparade",
  checkout_zone_error: "Leveranszon fel",
  checkout_stripe_confirm_failed: "Kortnekat i Stripe",
  checkout_confirm_failed: "Checkout-bekräftelse misslyckades",
  age_confirmation_shown: "Åldersbekräftelse visad",
  age_confirmed: "Ålder bekräftad",
  age_confirmation_failed: "Åldersbekräftelse underkänd",
  checkout_started: "Checkout startad",
  checkout_step_viewed: "Checkout-steg visat",
  checkout_step_completed: "Checkout-steg klart",
  checkout_step_blocked: "Checkout-steg blockerat",
  shipping_quote_failed: "Fraktpris kunde inte beräknas",
  shipping_preview_failed: "Fraktförhandsvisning misslyckades",
  checkout_error: "Checkout-fel",
  delivery_ineligible: "Leverans ej möjlig",
  checkout_abandoned: "Checkout övergiven",
  checkout_completed: "Betalning genomförd",
  reservation_completed: "Reservation skapad",
  checkout_login_wall_shown: "Inloggningsvägg i checkout",
  checkout_membership_wall_shown: "Medlemskapsvägg i checkout",
  producer_reservation_approved: "Producent godkände reservation",
  producer_reservation_rejected: "Producent avslog reservation",
  terms_accepted: "Köpvillkor godkända",
  add_to_cart: "Tillagd i varukorg",
  add_to_cart_failed: "Misslyckad tillägg i varukorg",
  remove_from_cart: "Borttagen från varukorg",
  cart_opened: "Varukorg öppnad",
  cart_validation_shown: "Visade 6-pack-validering",
  cart_validation_passed: "6-pack validerad",
  cart_validation_failed: "6-pack validering misslyckades",
  sticky_atc_shown: "Sticky köp-knapp visad",
  sticky_atc_clicked: "Sticky köp-knapp klickad",
  six_pack_rule_viewed: "6-flaskorsregeln visad",
  six_pack_source_clicked: "6-flaskors källlänk klickad",
  pdp_price_line_viewed: "PDP-prisrad visad",
  pdp_section_opened: "PDP-sektion öppnad",
  faq_link_clicked: "FAQ-länk klickad",
  pdp_reco_view: "PDP-rekommendation visad",
  pdp_reco_click: "PDP-rekommendation klickad",
  pdp_delivery_info_click: "PDP-leveransinfo klickad",
  pdp_price_click: "PDP-pris klickat",
  page_view: "Sidvisning",
  session_engaged: "Session med mänsklig signal",
  product_viewed: "Produktvy",
  price_viewed: "Pris visat",
  pallet_status_viewed: "Pallstatus visad",
  product_list_viewed: "Produktlista",
  producer_boxes_cta_clicked: "Vinlådor-CTA klickad",
  filter_used: "Filter använt",
  signup_started: "Inloggningssteg visat (e-post)",
  signup_completed: "Inloggning via e-post klar",
  signup_abandoned: "Inloggningssteg övergivet",
  payment_failed: "Checkout-bekräftelse misslyckades",
  age_verification_shown: "Åldersbekräftelse visad",
  age_verification_passed: "Ålder bekräftad",
  age_verification_failed: "Åldersbekräftelse underkänd",
  b2b_contact_clicked: "B2B-kontakt klickad",
  b2b_inquiry_started: "B2B-förfrågan startad",
  b2b_inquiry_submitted: "B2B-förfrågan skickad",
  b2b_tasting_requested: "B2B-provning registrerad",
  b2b_quote_sent: "B2B-offert skickad",
  b2b_order_created: "B2B-order skapad",
};

export function eventTypeLabelSv(raw: string): string {
  const canonical = canonicalizeEventType(raw);
  return EVENT_TYPE_LABELS_SV[raw] ?? EVENT_TYPE_LABELS_SV[canonical] ?? canonical;
}

/** Phase labels for checkout_step_viewed metadata.phase */
export function checkoutPhaseLabelSv(phase: string | null | undefined): string {
  if (!phase) return "okänd";
  if (phase === "postal") return "postnummer";
  if (phase === "delivery") return "leverans";
  if (phase === "compliance" || phase === "age_terms") return "ålder & villkor";
  if (phase === "payment" || phase === "payment_ready") return "betalning";
  return phase;
}
