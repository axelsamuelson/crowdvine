import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { wineDisplayTitle } from "@/lib/wine-display-title";
import { getAppUrl, getInternalFetchHeaders } from "@/lib/app-url";
import { DEFAULT_WINE_IMAGE_PATH } from "@/lib/constants";
import { b2cWholeKronorFromOre } from "@/lib/cart/b2c-line-pricing";
import { calculateRoundedB2BPriceExclVat } from "@/lib/price-breakdown";
import { resolveWineAlcoholTaxCents } from "@/lib/wine-alcohol-tax";
import { isB2BHost } from "@/lib/b2b-site";
import { resolveWineAbv } from "@/lib/product/wine-enrichment";
import {
  extractWineArray,
  extractWineText,
} from "@/lib/i18n/wine-locale";
import type { AppLocale } from "@/lib/i18n/locale";
import type { Product } from "@/lib/shopify/types";
import {
  aggregateB2BPalletStock,
  aggregateB2BPalletStockWithFullPalletTotals,
  B2B_PALLET_ITEM_STOCK_SELECT,
  fetchB2BWineAvailability,
  fetchB2BWineIsNew,
} from "@/lib/b2b-pallet-stock";
import {
  isWineAvailableForSale,
  resolveProductAvailableForSale,
} from "@/lib/wine-availability";
import { firstSentence } from "@/lib/text/first-sentence";
import { producerDisplayName } from "@/lib/producer-display-name";
import {
  buildWineBoxSeoDescription,
  buildWineBoxSeoTitle,
} from "@/lib/seo/wine-box-metadata";

function parseWineTasteTags(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (tag): tag is string => typeof tag === "string" && tag.trim().length > 0,
  );
}

const META_DESCRIPTION_MAX_LENGTH = 155;
const UNKNOWN_PRODUCER_LABEL = "Unknown Producer";

function isKnownProducerName(name: string | null | undefined): boolean {
  const trimmed = name?.trim();
  return Boolean(trimmed && trimmed !== UNKNOWN_PRODUCER_LABEL);
}

function buildPdpSeoTitle(
  wineName: string,
  vintage: string | null | undefined,
  producerName: string,
): string {
  const base = wineDisplayTitle(wineName, vintage);
  if (!isKnownProducerName(producerName)) return base;
  return `${base} — ${producerName.trim()}`;
}

function trimPlaceName(value: string | null | undefined): string | null {
  const trimmed = value?.trim() ?? "";
  return trimmed || null;
}

/** wines.region, then producers.region. Empty when both are missing. */
export function pdpSeoRegion(
  wineRegion: string | null | undefined,
  producerRegion: string | null | undefined,
): string | null {
  return trimPlaceName(wineRegion) ?? trimPlaceName(producerRegion);
}

function pdpSeoSuffix(
  locale: "sv" | "en",
  producer: string | null,
  region: string | null,
  withDelivery: boolean,
): string {
  const delivery =
    locale === "sv"
      ? " Hemleverans i Sverige."
      : " Home delivery in Sweden.";
  let clause = "";
  if (producer && region) {
    clause =
      locale === "sv"
        ? ` Naturvin från ${producer}, ${region}.`
        : ` Natural wine from ${producer}, ${region}.`;
  } else if (producer) {
    clause =
      locale === "sv"
        ? ` Naturvin från ${producer}.`
        : ` Natural wine from ${producer}.`;
  } else if (region) {
    clause =
      locale === "sv"
        ? ` Naturvin från ${region}.`
        : ` Natural wine from ${region}.`;
  }
  return withDelivery ? `${clause}${delivery}` : clause;
}

export function buildPdpSeoDescription(
  locale: "sv" | "en",
  options: {
    summaryText: string | null;
    tastingNotesText: string | null;
    grapeVarieties: string[];
    producerName: string;
    region?: string | null;
  },
): string {
  const { summaryText, tastingNotesText, grapeVarieties, producerName } =
    options;
  const grapeFallback = grapeVarieties.join(", ") || "";
  const lead =
    firstSentence(summaryText) || firstSentence(tastingNotesText) || null;

  if (!lead) return grapeFallback;

  const producer = isKnownProducerName(producerName)
    ? producerName.trim()
    : null;
  const region = trimPlaceName(options.region);

  const fullSuffix = pdpSeoSuffix(locale, producer, region, true);
  const shortSuffix = pdpSeoSuffix(locale, producer, region, false);

  const withFull = `${lead}${fullSuffix}`;
  if (withFull.length <= META_DESCRIPTION_MAX_LENGTH) return withFull;

  const withShort = `${lead}${shortSuffix}`;
  if (withShort.length <= META_DESCRIPTION_MAX_LENGTH) return withShort;

  const budget = META_DESCRIPTION_MAX_LENGTH - shortSuffix.length;
  if (budget <= 10) return grapeFallback || lead.slice(0, META_DESCRIPTION_MAX_LENGTH);

  const truncated =
    lead.length <= budget
      ? lead
      : `${lead.slice(0, budget - 1).trimEnd()}…`;
  return `${truncated}${shortSuffix}`;
}

/** Direct DB lookup — bypasses HTTP and Deployment Protection. */
export async function getCrowdvineProductByHandle(options: {
  handle: string;
  locale?: AppLocale;
  host?: string | null;
  /** Explicit site. When omitted, `host` is used. Missing both stays B2C. */
  isB2BSite?: boolean;
}): Promise<Product | null> {
  const sb = getSupabaseAdmin();
  const handle = options.handle;
  const locale = options.locale ?? "sv";
  const isB2BSite = options.isB2BSite ?? isB2BHost(options.host ?? null);

  // Check if this is a wine box handle
  if (handle.startsWith("wine-box-")) {
    const wineBoxId = handle.replace("wine-box-", "");

    try {
      // Get wine box calculations
      const { getAllWineBoxCalculations } = await import(
        "@/lib/wine-box-calculations"
      );
      const calculations = await getAllWineBoxCalculations();

      // Find the specific wine box
      const calc = calculations.find((c) => c.wineBoxId === wineBoxId);

      if (!calc) {
        return null;
      }

      // Box price = sum of bottle list prices (inkl. moms), same as producer boxes.
      const priceAmount = (calc.totalCents / 100).toFixed(2);
      const hasBoxDiscount = calc.discountPercentage > 0;
      const product = {
        id: calc.wineBoxId,
        title: calc.name,
        description: calc.description,
        descriptionHtml: `<p>${calc.description}</p>`,
        handle: `wine-box-${calc.wineBoxId}`,
        productType: "wine-box",
        categoryId: "wine-boxes-collection",
        priceRange: {
          minVariantPrice: {
            amount: priceAmount,
            currencyCode: "SEK",
          },
          maxVariantPrice: {
            amount: priceAmount,
            currencyCode: "SEK",
          },
        },
        priceBreakdown: {
          basePriceCents: calc.totalCents,
        },
        featuredImage: {
          id: `${calc.wineBoxId}-img`,
          url:
            calc.imageUrl ||
            "https://images.unsplash.com/photo-1510812431401-41d2bd2722f3?w=600&h=600&fit=crop",
          altText: calc.name,
          width: 600,
          height: 600,
        },
        images: [
          {
            id: `${calc.wineBoxId}-img`,
            url:
              calc.imageUrl ||
              "https://images.unsplash.com/photo-1510812431401-41d2bd2722f3?w=600&h=600&fit=crop",
            altText: calc.name,
            width: 600,
            height: 600,
          },
        ],
        variants: [
          {
            id: `${calc.wineBoxId}-variant`,
            title: `${calc.bottleCount} Bottles`,
            availableForSale: true,
            price: {
              amount: priceAmount,
              currencyCode: "SEK",
            },
            selectedOptions: [
              { name: "Size", value: `${calc.bottleCount} Bottles` },
              ...(hasBoxDiscount
                ? [
                    {
                      name: "Discount",
                      value: `${Math.round(calc.discountPercentage)}% off`,
                    },
                  ]
                : []),
            ],
          },
        ],
        options: [
          {
            id: "size",
            name: "Size",
            values: [
              {
                id: `${calc.bottleCount}-bottles`,
                name: `${calc.bottleCount} Bottles`,
              },
            ],
          },
          ...(hasBoxDiscount
            ? [
                {
                  id: "discount",
                  name: "Discount",
                  values: [
                    {
                      id: `${Math.round(calc.discountPercentage)}-discount`,
                      name: `${Math.round(calc.discountPercentage)}% off`,
                    },
                  ],
                },
              ]
            : []),
        ],
        tags: [
          `${calc.bottleCount}-bottles`,
          ...(hasBoxDiscount
            ? [`${calc.discountPercentage}-discount`]
            : []),
        ],
        seo: {
          title: buildWineBoxSeoTitle(calc.name, locale),
          description: buildWineBoxSeoDescription(locale, calc.description),
        },
        availableForSale: true,
        currencyCode: "SEK",
        updatedAt: new Date().toISOString(),
        createdAt: new Date().toISOString(),
        ...(hasBoxDiscount
          ? {
              discountInfo: {
                totalWinePrice: calc.totalWinePrice,
                discountAmount: calc.discountAmount,
                discountPercentage: calc.discountPercentage,
                finalPrice: calc.finalPrice,
                wines: calc.wines,
              },
            }
          : {
              // Contents for PDP; no box discount under bottle-sum pricing
              boxContents: calc.wines,
            }),
      };

      return product as Product;
    } catch (error) {
      console.error("Error fetching wine box:", error);
      return null;
    }
  }

  // Handle regular wine products
  // First get the wine ID from handle (optionally filter by is_live if column exists)
  let wineIdResult = await sb
    .from("wines")
    .select("id")
    .eq("handle", handle)
    .eq("is_live", true)
    .single();

  if (wineIdResult.error && /is_live|column.*does not exist/i.test(wineIdResult.error.message ?? "")) {
    wineIdResult = await sb
      .from("wines")
      .select("id")
      .eq("handle", handle)
      .single();
  }

  if (wineIdResult.error || !wineIdResult.data)
    return null;

  const wineIdData = wineIdResult.data;

  const wineSelect = `
        id,
        wine_name,
        vintage,
        grape_varieties,
        color,
        handle,
        base_price_cents,
        cost_amount,
        cost_currency,
        exchange_rate,
        alcohol_tax_cents,
        margin_percentage,
        b2b_margin_percentage,
        b2b_stock,
        label_image_path,
        producer_id,
        description,
        description_html,
        summary,
        appellation,
        terroir,
        vinification,
        abv,
        alcohol_percentage,
        tasting_notes,
        farming,
        additives,
        serving_temp_c,
        food_pairing,
        elevation_masl,
        style_scale,
        winemaker_notes,
        awards,
        ageing,
        soil_type,
        tags,
        available_for_sale,
        source_type,
        source_name,
        region,
        producers!inner(name, display_name, region, subregion, lat, lon, boost_active)
      `;

  const wineSelectWithoutExtendedEnrichment = `
        id,
        wine_name,
        vintage,
        grape_varieties,
        color,
        handle,
        base_price_cents,
        cost_amount,
        cost_currency,
        exchange_rate,
        alcohol_tax_cents,
        margin_percentage,
        b2b_margin_percentage,
        b2b_stock,
        label_image_path,
        producer_id,
        description,
        description_html,
        summary,
        appellation,
        terroir,
        vinification,
        abv,
        alcohol_percentage,
        tasting_notes,
        farming,
        additives,
        serving_temp_c,
        food_pairing,
        elevation_masl,
        winemaker_notes,
        awards,
        tags,
        available_for_sale,
        source_type,
        source_name,
        region,
        producers!inner(name, display_name, region, subregion, lat, lon, boost_active)
      `;

  let result = await sb
    .from("wines")
    .select(wineSelect)
    .eq("is_live", true)
    .eq("id", wineIdData.id)
    .single();

  if (
    result.error &&
    /ageing|soil_type|additives|style_scale|column.*does not exist/i.test(result.error.message ?? "")
  ) {
    result = await sb
      .from("wines")
      .select(wineSelectWithoutExtendedEnrichment)
      .eq("is_live", true)
      .eq("id", wineIdData.id)
      .single();
    if (result.data) {
      (result.data as Record<string, unknown>).ageing = null;
      (result.data as Record<string, unknown>).soil_type = null;
      (result.data as Record<string, unknown>).additives = null;
      (result.data as Record<string, unknown>).style_scale = null;
      (result.data as Record<string, unknown>).tags = null;
    }
  }

  if (result.error && /is_live|column.*does not exist|summary|appellation|terroir|vinification|abv|tasting_notes|farming|serving_temp_c|food_pairing|elevation_masl|winemaker_notes|awards|tags/i.test(result.error.message ?? "")) {
    const wineSelectWithoutSummary = `
        id, wine_name, vintage, grape_varieties, color, handle,
        base_price_cents, cost_amount, cost_currency, exchange_rate,
        alcohol_tax_cents, margin_percentage, b2b_margin_percentage, b2b_stock,
        label_image_path, producer_id, description, description_html,
        source_type, source_name, region,
        producers!inner(name, display_name, region, boost_active)
      `;
    result = await sb
      .from("wines")
      .select(wineSelectWithoutSummary)
      .eq("id", wineIdData.id)
      .eq("is_live", true)
      .single();
    if (result.error && /is_live|column.*does not exist/i.test(result.error.message ?? "")) {
      result = await sb
        .from("wines")
        .select(wineSelectWithoutSummary)
        .eq("id", wineIdData.id)
        .single();
    }
    if (result.data) {
      const row = result.data as Record<string, unknown>;
      row.summary = null;
      row.tasting_notes = null;
      row.farming = null;
      row.additives = null;
      row.serving_temp_c = null;
      row.food_pairing = null;
      row.elevation_masl = null;
      row.style_scale = null;
      row.winemaker_notes = null;
      row.awards = null;
      row.ageing = null;
      row.soil_type = null;
      row.tags = null;
    }
  }

  const data = result.data;
  const error = result.error;

  if (error || !data)
    return null;

  // Hide wines whose producer is offline / inactive (aligned with sitemap indexable wines)
  const producerId = (data as { producer_id?: string | null }).producer_id;
  if (producerId) {
    const { data: prod } = await sb
      .from("producers")
      .select("is_live, status")
      .eq("id", producerId)
      .maybeSingle();
    const producer = prod as { is_live?: boolean | null; status?: string | null } | null;
    if (producer?.is_live === false) return null;
    if (producer?.status != null && producer.status !== "active") return null;
  }

  // Get wine images
  const { data: wineImages } = await sb
    .from("wine_images")
    .select("image_path, alt_text, sort_order, is_primary")
    .eq("wine_id", wineIdData.id)
    .order("sort_order", { ascending: true });

  const i = data;

  // Fetch live exchange rate for B2B price when cost is not SEK
  let exchangeRate = i.exchange_rate || 1;
  const costCurrency = (i.cost_currency || "EUR") as string;
  if (costCurrency !== "SEK") {
    try {
      const base = getAppUrl();
      const headers = getInternalFetchHeaders();
      const res = await fetch(
        `${base}/api/exchange-rates?from=${costCurrency}&to=SEK`,
        { cache: "no-store", headers },
      );
      const rateData = res.ok ? await res.json() : null;
      if (rateData?.rate && Number.isFinite(rateData.rate)) {
        exchangeRate = rateData.rate;
      }
    } catch {
      /* keep DB rate */
    }
  }

  // Parse grape varieties from string or use array
  const grapeVarieties = Array.isArray(i.grape_varieties)
    ? i.grape_varieties
    : i.grape_varieties
      ? i.grape_varieties.split(",").map((g: string) => g.trim())
      : [];

  // Use color_name if available, otherwise use color
  const colorName = i.color;

  // Helper function to convert relative paths to full URLs
  const convertToFullUrl = (path: string | null | undefined): string => {
    if (!path) return DEFAULT_WINE_IMAGE_PATH;

    // Clean up any newline characters or whitespace
    const cleanPath = path.trim().replace(/\n/g, "");

    if (
      !cleanPath ||
      cleanPath === DEFAULT_WINE_IMAGE_PATH ||
      /(?:^|\/)default-wine\.png$/i.test(cleanPath)
    ) {
      return DEFAULT_WINE_IMAGE_PATH;
    }

    if (cleanPath.startsWith("http")) {
      if (/(?:^|\/)default-wine\.png$/i.test(cleanPath)) {
        return DEFAULT_WINE_IMAGE_PATH;
      }
      return cleanPath; // Already a full URL
    }
    if (cleanPath.startsWith("/uploads/")) {
      const baseUrl = getAppUrl();
      const fileName = cleanPath.replace("/uploads/", "").trim();
      if (!fileName || /default-wine\.png$/i.test(fileName)) {
        return DEFAULT_WINE_IMAGE_PATH;
      }
      return `${baseUrl}/api/images/${fileName}`;
    }
    const baseUrl = getAppUrl();
    return `${baseUrl}${cleanPath.startsWith("/") ? "" : "/"}${cleanPath}`;
  };

  // Get images for this wine
  const images =
    wineImages && wineImages.length > 0
      ? wineImages.map((img: any) => ({
          id: `${i.id}-img-${img.sort_order}`,
          url: convertToFullUrl(img.image_path),
          altText: img.alt_text || i.wine_name,
          width: 600,
          height: 600,
        }))
      : [
          {
            id: `${i.id}-img`,
            url: convertToFullUrl(i.label_image_path),
            altText: i.wine_name,
            width: 600,
            height: 600,
          },
        ];

  const featuredImage = images[0] || {
    id: `${i.id}-img`,
    url: convertToFullUrl(i.label_image_path),
    altText: i.wine_name,
    width: 600,
    height: 600,
  };

  const localeForWine = locale as "sv" | "en";
  // EN storefront: never fall back to Swedish or shared boilerplate body copy.
  const textOpts =
    localeForWine === "en" ? ({ fallback: false } as const) : undefined;

  const tastingNotesText = extractWineText(
    i.tasting_notes,
    localeForWine,
    textOpts,
  );
  const summaryText = extractWineText(i.summary, localeForWine, textOpts);
  const tastingLead = firstSentence(tastingNotesText);

  const rawDescription = extractWineText(
    i.description,
    localeForWine,
    textOpts,
  );
  const wineDescription = rawDescription || tastingLead || "";

  // description_html is locale-blind; do not reuse it on EN when EN body is empty.
  const wineDescriptionHtml =
    localeForWine === "en"
      ? wineDescription
        ? `<p>${wineDescription}</p>`
        : ""
      : i.description_html ||
        (wineDescription ? `<p>${wineDescription}</p>` : "");

  // B2B stock and shipping: from Dirty Wine pallets.
  let b2bStock: number | null = null;
  let shippingPerBottleSek = 0;
  try {
    const { data: palletItems, error } = await sb
      .from("b2b_pallet_shipment_items")
      .select(B2B_PALLET_ITEM_STOCK_SELECT)
      .eq("wine_id", wineIdData.id)
      .eq("b2b_pallet_shipments.is_active", true);
    if (error) throw error;
    if (palletItems && palletItems.length > 0) {
      const { stockMap, shippingMap } =
        await aggregateB2BPalletStockWithFullPalletTotals(sb, palletItems, {
          sellableOnly: true,
        });
      b2bStock = stockMap.get(wineIdData.id) ?? 0;
      shippingPerBottleSek = shippingMap.get(wineIdData.id) ?? 0;
    }
  } catch {
    /* cost_cents, is_active or b2b_pallet_shipments may not exist - fallback to stock only */
    try {
      const { data: fallback } = await sb
        .from("b2b_pallet_shipment_items")
        .select(
          "wine_id, quantity, quantity_sold, shipment_id, b2b_pallet_shipments!inner(is_active)",
        )
        .eq("wine_id", wineIdData.id)
        .eq("b2b_pallet_shipments.is_active", true);
      if (fallback?.length) {
        const { stockMap } = aggregateB2BPalletStock(fallback, {
          sellableOnly: true,
        });
        b2bStock = stockMap.get(wineIdData.id) ?? 0;
      }
    } catch {
      /* ignore */
    }
  }
  if (!isB2BSite && b2bStock == null && i.b2b_stock != null) {
    b2bStock = Number(i.b2b_stock);
  }
  const b2bAvailabilityByWineId = isB2BSite
    ? await fetchB2BWineAvailability(
        sb,
        [wineIdData.id],
        new Map([[wineIdData.id, b2bStock]]),
      )
    : null;
  const b2bAvailability = b2bAvailabilityByWineId?.get(wineIdData.id);
  if (isB2BSite && b2bAvailability === "hidden") return null;
  const b2bIsNew = isB2BSite
    ? (await fetchB2BWineIsNew(sb, [wineIdData.id])).has(wineIdData.id)
    : undefined;
  const catalogAvailableForSale = isWineAvailableForSale(
    (i as { available_for_sale?: boolean }).available_for_sale,
  );
  const availableForSale = resolveProductAvailableForSale({
    isB2BSite,
    b2bStock,
    availableForSale: catalogAvailableForSale,
  });

  const specs: Record<string, string> = {};
  const producerEmbed = i.producers as {
    name?: string;
    display_name?: string | null;
    region?: string;
    subregion?: string;
    lat?: number | null;
    lon?: number | null;
    boost_active?: boolean;
  } | null;
  const producerRegion = producerEmbed?.region;
  if (producerRegion?.trim()) specs["Region"] = producerRegion.trim();
  if (i.appellation?.trim()) specs["Appellation"] = i.appellation.trim();
  if (i.terroir?.trim()) specs["Terroir"] = i.terroir.trim();
  if (i.vinification?.trim()) specs["Vinification"] = i.vinification.trim();
  const resolvedAbv = resolveWineAbv(i.abv, i.alcohol_percentage);
  if (resolvedAbv) specs["ABV"] = resolvedAbv;

  const tasteTags = parseWineTasteTags(i.tags);
  const producerName = producerEmbed?.name || UNKNOWN_PRODUCER_LABEL;
  const producerDisplayNameValue =
    typeof producerEmbed?.display_name === "string"
      ? producerEmbed.display_name.trim() || null
      : null;
  const shownProducerName = producerDisplayName({
    name: producerName,
    display_name: producerDisplayNameValue,
  });
  const seoTitle = buildPdpSeoTitle(i.wine_name, i.vintage, shownProducerName);
  const wineRegion =
    typeof (i as { region?: string | null }).region === "string"
      ? (i as { region?: string | null }).region
      : null;
  const seoDescription = buildPdpSeoDescription(localeForWine, {
    summaryText,
    tastingNotesText,
    grapeVarieties,
    producerName: shownProducerName,
    region: pdpSeoRegion(wineRegion, producerRegion),
  });

  const wineEnrichment = {
    tasting_notes: tastingNotesText,
    appellation: i.appellation?.trim() ? i.appellation.trim() : null,
    farming: i.farming?.trim() ? i.farming.trim() : null,
    additives: extractWineText(i.additives, localeForWine),
    serving_temp_c: i.serving_temp_c?.trim() ? i.serving_temp_c.trim() : null,
    abv: resolvedAbv,
    alcohol_percentage:
      i.alcohol_percentage != null && Number.isFinite(Number(i.alcohol_percentage))
        ? Number(i.alcohol_percentage)
        : null,
    food_pairing:
      extractWineArray(i.food_pairing, localeForWine)?.filter((s: string) =>
        s?.trim(),
      ) ?? null,
    soil_type: extractWineText(i.soil_type, localeForWine),
    elevation_masl:
      i.elevation_masl != null && Number.isFinite(Number(i.elevation_masl))
        ? Number(i.elevation_masl)
        : null,
    style_scale:
      i.style_scale != null &&
      Number.isFinite(Number(i.style_scale)) &&
      Number(i.style_scale) >= 1 &&
      Number(i.style_scale) <= 5
        ? Number(i.style_scale)
        : null,
    ageing: extractWineText(i.ageing, localeForWine),
    winemaker_notes: extractWineText(i.winemaker_notes, localeForWine),
    awards:
      extractWineArray(i.awards, localeForWine)?.filter((s: string) => s?.trim()) ??
      null,
    grapeVarieties: grapeVarieties.length > 0 ? grapeVarieties : null,
    color: colorName?.trim() ? colorName.trim() : null,
    taste_tags: tasteTags,
  };

  const product = {
    id: i.id,
    title: wineDisplayTitle(i.wine_name, i.vintage),
    description: wineDescription,
    descriptionHtml: wineDescriptionHtml,
    /** Short summary for PDP white box; null if not set. */
    summary: summaryText || tastingLead || null,
    /** Wine specs for bullet list under description (Region, Appellation, Terroir, Vinification, ABV). */
    specs: Object.keys(specs).length > 0 ? specs : null,
    /** Enrichment fields for PDP sections (tasting notes, farming, food pairing, etc.). */
    wineEnrichment,
    /** wines.farming certification (shop filter). */
    farming: i.farming?.trim() ? i.farming.trim() : null,
    taste_tags: tasteTags,
    handle: i.handle,
    productType: "wine",
    categoryId: i.producer_id,
    producerId: i.producer_id,
    producerName,
    producerDisplayName: producerDisplayNameValue,
    sourceType:
      typeof i.source_type === "string" && i.source_type.trim()
        ? i.source_type.trim()
        : null,
    sourceName:
      typeof (i as { source_name?: string | null }).source_name === "string" &&
      (i as { source_name?: string | null }).source_name!.trim()
        ? (i as { source_name?: string | null }).source_name!.trim()
        : null,
    region:
      typeof (i as { region?: string | null }).region === "string" &&
      (i as { region?: string | null }).region!.trim()
        ? (i as { region?: string | null }).region!.trim()
        : null,
    producerLocation: producerEmbed
      ? {
          lat: producerEmbed.lat ?? null,
          lon: producerEmbed.lon ?? null,
          subregion: producerEmbed.subregion ?? null,
          region: producerEmbed.region ?? null,
        }
      : null,
    producerBoostActive: producerEmbed?.boost_active === true,
    options: [
      // Add grape varieties as an option
      {
        id: "grape-varieties",
        name: "Grape Varieties",
        values: grapeVarieties.map((variety: string) => ({
          id: variety.toLowerCase().replace(/\s+/g, "-"),
          name: variety,
        })),
      },
      // Add color as an option
      {
        id: "color",
        name: "Color",
        values: colorName
          ? [
              {
                id: colorName.toLowerCase().replace(/\s+/g, "-"),
                name: colorName,
              },
            ]
          : [],
      },
    ],
    variants: [
      {
        id: `${i.id}-default`,
        title: "750 ml",
        availableForSale,
        price: {
          amount: b2cWholeKronorFromOre(i.base_price_cents).toString(),
          currencyCode: "SEK",
        },
        selectedOptions: [
          // Add grape varieties to variant
          ...grapeVarieties.map((grape: string) => ({
            name: "Grape Varieties",
            value: grape,
          })),
          // Add color to variant
          ...(colorName
            ? [
                {
                  name: "Color",
                  value: colorName,
                },
              ]
            : []),
        ],
      },
    ],
    priceRange: {
      minVariantPrice: {
        amount: b2cWholeKronorFromOre(i.base_price_cents).toString(),
        currencyCode: "SEK",
      },
      maxVariantPrice: {
        amount: b2cWholeKronorFromOre(i.base_price_cents).toString(),
        currencyCode: "SEK",
      },
    },
    featuredImage,
    images,
    seo: { title: seoTitle, description: seoDescription },
    tags: [
      // Add grape varieties as tags
      ...grapeVarieties,
      // Add color as tag
      ...(colorName ? [colorName] : []),
    ],
    availableForSale,
    catalogAvailableForSale,
    currencyCode: "SEK",
    updatedAt: new Date().toISOString(),
    createdAt: new Date().toISOString(),
    b2bStock: b2bStock ?? undefined,
    b2bAvailability,
    b2bIsNew,
    priceBreakdown: {
      costAmount: i.cost_amount || 0,
      exchangeRate,
      alcoholTaxCents: resolveWineAlcoholTaxCents(i.alcohol_tax_cents),
      marginPercentage: i.margin_percentage || 0,
      basePriceCents: i.base_price_cents,
      b2bMarginPercentage: i.b2b_margin_percentage ?? undefined,
      b2bShippingPerBottleSek: shippingPerBottleSek,
      b2bPriceExclVat:
        i.b2b_margin_percentage != null &&
        i.b2b_margin_percentage >= 0 &&
        i.b2b_margin_percentage < 100
          ? calculateRoundedB2BPriceExclVat(
              i.cost_amount || 0,
              exchangeRate,
              resolveWineAlcoholTaxCents(i.alcohol_tax_cents),
              i.b2b_margin_percentage,
              shippingPerBottleSek,
            )
          : undefined,
    },
  };

  return product as Product;
}
