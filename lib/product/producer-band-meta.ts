import { getProducerBySlugForLocale } from "@/lib/crowdvine/producer-by-slug-data";
import type { AppLocale } from "@/lib/i18n/locale";
import type { ProducerBandLocationInput } from "@/lib/product/producer-band";

export type ProducerBandMeta = {
  intro: string | null;
  location: ProducerBandLocationInput;
};

/**
 * Load verified producer intro + location fields for ProducerBand.
 * Returns null when the slug is missing or the producer is not found.
 */
export async function loadProducerBandMeta(
  producerSlug: string | null | undefined,
  locale: AppLocale,
): Promise<ProducerBandMeta | null> {
  const slug = producerSlug?.trim();
  if (!slug) return null;

  const payload = await getProducerBySlugForLocale(slug, locale);
  if (!payload?.producer) return null;

  const p = payload.producer;
  return {
    intro: p.bio_short?.trim() || null,
    location: {
      name: p.name,
      region: p.region,
      subregion: p.subregion,
      certification: p.certification,
      certificationVerifiedUrl: p.certification_verified_url,
      certificationInConversion: p.certification_in_conversion,
      certificationLapsed: p.certification_lapsed,
    },
  };
}
