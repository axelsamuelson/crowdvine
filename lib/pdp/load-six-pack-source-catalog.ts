import "server-only";

import { cache } from "react";
import {
  sixPackSourceCatalogEntryFromWine,
  type SixPackSourceCatalogEntry,
} from "@/lib/pdp/six-pack-source";
import type { AppLocale } from "@/lib/i18n/locale";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

type LiveWinePackingRow = {
  producer_id: string | null;
  source_type: string | null;
  source_name: string | null;
  region: string | null;
  producers:
    | { name: string | null; display_name: string | null }
    | { name: string | null; display_name: string | null }[]
    | null;
};

function oneProducer(
  producers: LiveWinePackingRow["producers"],
): { name: string | null; display_name: string | null } | null {
  if (!producers) return null;
  return Array.isArray(producers) ? producers[0] ?? null : producers;
}

/**
 * Live packing sources for PDP six-pack uniqueness (wholesaler Blandlåda labels).
 * Cached per request; keyed by packingSourceId.
 */
export const loadSixPackSourceCatalog = cache(
  async (locale: AppLocale): Promise<SixPackSourceCatalogEntry[]> => {
    const sb = getSupabaseAdmin();
    const { data, error } = await sb
      .from("wines")
      .select(
        "producer_id, source_type, source_name, region, producers!inner(name, display_name)",
      )
      .eq("is_live", true)
      .limit(5000);

    if (error || !data) {
      console.error("[pdp] six-pack source catalog:", error?.message);
      return [];
    }

    const byId = new Map<string, SixPackSourceCatalogEntry>();
    for (const raw of data as LiveWinePackingRow[]) {
      const producer = oneProducer(raw.producers);
      const entry = sixPackSourceCatalogEntryFromWine(
        {
          sourceType: raw.source_type,
          sourceName: raw.source_name,
          producerId: raw.producer_id,
          region: raw.region,
          legalProducerName: producer?.name,
          producerDisplayName: producer?.display_name,
        },
        locale,
      );
      // Keep first; labels for the same id should match.
      if (!byId.has(entry.packingSourceId)) {
        byId.set(entry.packingSourceId, entry);
      }
    }
    return [...byId.values()];
  },
);
