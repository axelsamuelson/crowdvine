/**
 * Approved Systembolaget → PACT link mappings for the guides.
 *
 * Spec §5: matching must be a stored approved link, not computed at render
 * time (name normalisation produces false positives). Verified 2026-12-15
 * against sitemap + live producers. Prefer no DB migration — this map is
 * the store until curated columns exist.
 *
 * Wine match wins over producer match. Never link to non-live pages.
 * Never show a PACT price.
 */

export type PactWineLink = {
  kind: "wine";
  /** Public PDP path, e.g. /produkt/eclat-de-granite-2023 */
  href: string;
};

export type PactProducerLink = {
  kind: "producer";
  /** Public producer path, e.g. /producenter/domaine-serol */
  href: string;
  /** Display name for "Fler viner från {Producent} hos PACT" */
  displayName: string;
};

export type PactGuideLink = PactWineLink | PactProducerLink;

/**
 * Approved producer links keyed by Systembolaget product_number.
 * Live PDP wine matches: none as of 2026-12-15 (Sérol / Ostertag cuvées
 * exist in the catalog but are not live → 404).
 */
export const APPROVED_PACT_GUIDE_LINKS: Readonly<
  Record<string, PactGuideLink>
> = {
  // Domaine Sérol · Éclat de Granite
  "9220601": {
    kind: "producer",
    href: "/producenter/domaine-serol",
    displayName: "Domaine Sérol",
  },
  // Domaine Ostertag · Fronholz Riesling
  "9249201": {
    kind: "producer",
    href: "/producenter/domaine-ostertag",
    displayName: "Domaine Ostertag",
  },
  // François Chidaine · Les Tuffeaux
  "7054401": {
    kind: "producer",
    href: "/producenter/domaine-chidaine",
    displayName: "Domaine Chidaine",
  },
  // François Chidaine · Pétillant
  "7544501": {
    kind: "producer",
    href: "/producenter/domaine-chidaine",
    displayName: "Domaine Chidaine",
  },
};

export function pactLinkForProduct(
  productNumber: string,
): PactGuideLink | null {
  return APPROVED_PACT_GUIDE_LINKS[productNumber] ?? null;
}

/** Copy placeholders (Margaux owns final wording). Non-breaking space before →. */
export function pactLinkLabel(
  link: PactGuideLink,
  locale: "en" | "sv",
): string {
  if (link.kind === "wine") {
    return locale === "sv"
      ? "Finns även hos PACT\u00a0→"
      : "Also at PACT\u00a0→";
  }
  return locale === "sv"
    ? `Fler viner från ${link.displayName} hos PACT\u00a0→`
    : `More wines from ${link.displayName} at PACT\u00a0→`;
}
