/**
 * UI field catalog for Rapporter "Lägg till data" panel.
 * Labels/descriptions for live metrics reuse config.ts (single source of truth).
 * Dimension descriptions are Saga's texts (spec 3.7). Pure UI — no RPC/schema.
 */

import {
  DIMENSION_LABELS_SV,
  METRIC_CHIP_LABELS_SV,
  METRIC_DESCRIPTIONS_SV,
  METRIC_LABELS_SV,
  REPORT_DIMENSIONS,
  REPORT_METRICS,
  type ReportDimension,
  type ReportMetric,
} from "@/lib/analytics/v2/reports/config";

export type FieldTypeBadge =
  | "datum"
  | "text"
  | "antal"
  | "andel"
  | "tid"
  | "kronor";

export type FieldKind = "dimension" | "metric";

export type FieldCatalogEntry = {
  kind: FieldKind;
  /** Live key, or a placeholder id for Snart rows (not in REPORT_*). */
  key: string;
  label: string;
  /** Short chip label when different from `label` (order metrics). */
  chipLabel?: string;
  type: FieldTypeBadge;
  description: string;
  categoryId: string;
  /** Optional sub-group heading inside the checkbox list (e.g. Landning). */
  groupLabel?: string;
  exampleValues?: string;
  /** Placeholder / not yet wired — not selectable. */
  comingSoon?: boolean;
  /** Present in catalog but never shown (UTM ≈ 97 % empty). */
  hidden?: boolean;
};

export type FieldCategory = {
  id: string;
  kind: FieldKind;
  label: string;
  comingSoon?: boolean;
};

/** UTM dimensions exist as columns but stay hidden until filled. */
export const HIDDEN_UTM_DIMENSION_KEYS = [
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_content",
  "utm_term",
] as const;

const DIMENSION_DESCRIPTIONS_SV: Record<ReportDimension, string> = {
  day: "Besökets dag i svensk tid.",
  week:
    "Vecka med start på måndag, svensk tid. Veckor som inte täcker hela perioden märks som delvecka.",
  month:
    "Kalendermånad i svensk tid. Månader som inte täcker hela perioden märks som delmånad.",
  channel:
    "Hur besöket kom till sajten, t.ex. organisk sök, direkt eller intern hänvisning från egen sajt.",
  referrer_domain:
    'Domänen som länkade till sajten. Utan hänvisning visas "Ingen hänvisning".',
  device: "Mobil, dator eller surfplatta.",
  language: "Språket i besöket.",
  landing_type:
    "Typ av sida besöket startade på, t.ex. startsida, produktlista, produktsida eller guide.",
  landing_path:
    'Sidan besöket startade på. Startsidan visas som "/". Grafen visar topp 20 + Övriga, tabellen alla rader (upp till 500).',
  country: 'Besökarens land. Utan land visas "Okänt land".',
  market: "Sverige, övriga länder eller okänt land.",
};

const DIMENSION_TYPES: Record<ReportDimension, FieldTypeBadge> = {
  day: "datum",
  week: "datum",
  month: "datum",
  channel: "text",
  referrer_domain: "text",
  device: "text",
  language: "text",
  landing_type: "text",
  landing_path: "text",
  country: "text",
  market: "text",
};

const METRIC_TYPES: Record<ReportMetric, FieldTypeBadge> = {
  sessions: "antal",
  visitors: "antal",
  page_views: "antal",
  engaged: "antal",
  engagement_rate: "andel",
  bounce_rate: "andel",
  plp_sessions: "antal",
  pdp_sessions: "antal",
  cart_sessions: "antal",
  checkout_sessions: "antal",
  purchase_sessions: "antal",
  purchases: "antal",
  purchases_net: "antal",
  purchase_value_sek: "kronor",
  purchase_value_net_sek: "kronor",
  conversion_rate: "andel",
  median_duration_s: "tid",
};

function dim(
  key: ReportDimension,
  categoryId: string,
  extras?: Partial<Pick<FieldCatalogEntry, "groupLabel" | "exampleValues">>,
): FieldCatalogEntry {
  return {
    kind: "dimension",
    key,
    label: DIMENSION_LABELS_SV[key],
    type: DIMENSION_TYPES[key],
    description: DIMENSION_DESCRIPTIONS_SV[key],
    categoryId,
    ...extras,
  };
}

function met(
  key: ReportMetric,
  categoryId: string,
): FieldCatalogEntry {
  return {
    kind: "metric",
    key,
    label: METRIC_LABELS_SV[key],
    chipLabel: METRIC_CHIP_LABELS_SV[key],
    type: METRIC_TYPES[key],
    description: METRIC_DESCRIPTIONS_SV[key],
    categoryId,
  };
}

export const DIMENSION_CATEGORIES: FieldCategory[] = [
  { id: "dim_traffic", kind: "dimension", label: "Trafik" },
  { id: "dim_geo", kind: "dimension", label: "Marknad och geografi" },
  { id: "dim_time", kind: "dimension", label: "Tid" },
  { id: "dim_orders", kind: "dimension", label: "Ordrar", comingSoon: true },
  { id: "dim_product", kind: "dimension", label: "Produkt", comingSoon: true },
  { id: "dim_customer", kind: "dimension", label: "Kund", comingSoon: true },
];

export const METRIC_CATEGORIES: FieldCategory[] = [
  { id: "met_traffic", kind: "metric", label: "Trafik" },
  { id: "met_funnel", kind: "metric", label: "Tratt" },
  { id: "met_orders", kind: "metric", label: "Ordrar" },
  { id: "met_product", kind: "metric", label: "Produkt", comingSoon: true },
  { id: "met_customer", kind: "metric", label: "Kund", comingSoon: true },
];

/**
 * Ordered catalog: live fields + Snart placeholders + hidden UTM.
 * Live keys match REPORT_DIMENSIONS / REPORT_METRICS exactly once each.
 */
export const FIELD_CATALOG: FieldCatalogEntry[] = [
  // Dimensions — Trafik (Saga order)
  dim("channel", "dim_traffic"),
  dim("referrer_domain", "dim_traffic"),
  dim("device", "dim_traffic"),
  dim("language", "dim_traffic"),
  dim("landing_type", "dim_traffic", { groupLabel: "Landning" }),
  dim("landing_path", "dim_traffic", {
    groupLabel: "Landning",
    exampleValues: "/ · /vin · /guider/…",
  }),
  // Marknad och geografi
  dim("country", "dim_geo"),
  dim("market", "dim_geo"),
  // Tid
  dim("day", "dim_time"),
  dim("week", "dim_time"),
  dim("month", "dim_time"),
  // Snart dimensions (never empty list)
  {
    kind: "dimension",
    key: "fulfillment_channel",
    label: "Leveranssätt",
    type: "text",
    description: "Hur ordern levereras, t.ex. låda eller pall. Kommer snart.",
    categoryId: "dim_orders",
    comingSoon: true,
  },
  {
    kind: "dimension",
    key: "product",
    label: "Produkt",
    type: "text",
    description: "Vin eller produkt i besöket. Kommer snart.",
    categoryId: "dim_product",
    comingSoon: true,
  },
  {
    kind: "dimension",
    key: "customer",
    label: "Kund",
    type: "text",
    description: "Ny eller återkommande besökare. Kommer snart.",
    categoryId: "dim_customer",
    comingSoon: true,
  },
  // Hidden UTM
  ...HIDDEN_UTM_DIMENSION_KEYS.map(
    (key): FieldCatalogEntry => ({
      kind: "dimension",
      key,
      label: key,
      type: "text",
      description: "UTM-dimension dold tills data fylls (≈ 97 % tomt).",
      categoryId: "dim_traffic",
      hidden: true,
    }),
  ),

  // Metrics — Trafik
  met("sessions", "met_traffic"),
  met("visitors", "met_traffic"),
  met("engagement_rate", "met_traffic"),
  met("page_views", "met_traffic"),
  met("engaged", "met_traffic"),
  met("bounce_rate", "met_traffic"),
  met("median_duration_s", "met_traffic"),
  // Tratt (funnel order)
  met("plp_sessions", "met_funnel"),
  met("pdp_sessions", "met_funnel"),
  met("cart_sessions", "met_funnel"),
  met("checkout_sessions", "met_funnel"),
  // Ordrar (Axel 2026-12-13: brutto/netto, no amber)
  met("purchase_sessions", "met_orders"),
  met("conversion_rate", "met_orders"),
  met("purchases", "met_orders"),
  met("purchases_net", "met_orders"),
  met("purchase_value_sek", "met_orders"),
  met("purchase_value_net_sek", "met_orders"),
  // Snart metrics
  {
    kind: "metric",
    key: "product_metric",
    label: "Produktmått",
    type: "antal",
    description: "Mått per produkt. Kommer snart.",
    categoryId: "met_product",
    comingSoon: true,
  },
  {
    kind: "metric",
    key: "customer_metric",
    label: "Kundmått",
    type: "antal",
    description: "Mått per kund. Kommer snart.",
    categoryId: "met_customer",
    comingSoon: true,
  },
];

export function visibleCatalogFields(kind: FieldKind): FieldCatalogEntry[] {
  return FIELD_CATALOG.filter(
    (f) => f.kind === kind && !f.hidden && !f.comingSoon,
  );
}

export function catalogEntryByKey(
  kind: FieldKind,
  key: string,
): FieldCatalogEntry | undefined {
  return FIELD_CATALOG.find((f) => f.kind === kind && f.key === key && !f.hidden);
}

export function fieldChipLabel(entry: FieldCatalogEntry): string {
  return entry.chipLabel ?? entry.label;
}

export function categoriesFor(kind: FieldKind): FieldCategory[] {
  return kind === "dimension" ? DIMENSION_CATEGORIES : METRIC_CATEGORIES;
}

/** Live keys covered by the catalog (excludes Snart placeholders and hidden UTM). */
export function liveCatalogKeys(kind: FieldKind): string[] {
  return FIELD_CATALOG.filter(
    (f) => f.kind === kind && !f.hidden && !f.comingSoon,
  ).map((f) => f.key);
}

export function assertCatalogCoversLiveKeys(): {
  missingDimensions: string[];
  extraDimensions: string[];
  missingMetrics: string[];
  extraMetrics: string[];
} {
  const dimKeys = liveCatalogKeys("dimension");
  const metKeys = liveCatalogKeys("metric");
  const dimSet = new Set(dimKeys);
  const metSet = new Set(metKeys);
  const allowedDims = REPORT_DIMENSIONS as readonly string[];
  const allowedMets = REPORT_METRICS as readonly string[];
  return {
    missingDimensions: allowedDims.filter((k) => !dimSet.has(k)),
    extraDimensions: dimKeys.filter((k) => !allowedDims.includes(k)),
    missingMetrics: allowedMets.filter((k) => !metSet.has(k)),
    extraMetrics: metKeys.filter((k) => !allowedMets.includes(k)),
  };
}
