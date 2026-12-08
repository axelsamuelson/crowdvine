import { describe, expect, it } from "vitest";

import {
  getProducerProfileContent,
  getProducerProfileLocaleContent,
  PRODUCER_PROFILE_CONTENT_BY_SLUG,
} from "@/lib/producer-profile-content";
import { articleLinkText } from "@/lib/guides/guide-types";
import { buildGuideFaqPageJsonLd } from "@/lib/guides/guide-json-ld";
import { buildProducerWineryJsonLd } from "@/lib/seo/producer-json-ld";
import {
  publicFarmingValueForDisplay,
  wineExcludesOrganicLabel,
} from "@/lib/shop/organic-label-exclusions";
import { productQualifiesForOrganicShopFilter } from "@/lib/shop/farming-filter";
import type { Product } from "@/lib/shopify/types";

const FORBIDDEN_PHRASES = [
  "sulfitfri",
  "utan sulfiter",
  "sulfite-free",
  "indigen",
  "spontan",
];

function wine(
  partial: Partial<Product> & Pick<Product, "id" | "title" | "handle">,
): Product {
  return {
    description: "",
    descriptionHtml: "",
    featuredImage: { url: "", altText: "", width: 1, height: 1 },
    currencyCode: "SEK",
    priceRange: {
      minVariantPrice: { amount: "100", currencyCode: "SEK" },
      maxVariantPrice: { amount: "100", currencyCode: "SEK" },
    },
    seo: { title: partial.title, description: "" },
    options: [],
    tags: [],
    variants: [],
    images: [],
    availableForSale: true,
    ...partial,
  };
}

describe("producer profile v4.1 content", () => {
  it("covers the four approved producers", () => {
    expect(Object.keys(PRODUCER_PROFILE_CONTENT_BY_SLUG).sort()).toEqual([
      "chateau-del-ranq",
      "clos-fantine",
      "la-graine-sauvage",
      "thomas-chany",
    ]);
  });

  it("keeps titles and meta within the approved patterns", () => {
    const chany = getProducerProfileLocaleContent("thomas-chany", "sv")!;
    expect(chany.title).toBe(
      "Thomas Chany — naturvinproducent i Languedoc",
    );
    expect(chany.metaDescription.length).toBeLessThanOrEqual(155);

    const graineEn = getProducerProfileLocaleContent(
      "la-graine-sauvage",
      "en",
    )!;
    expect(graineEn.title).toBe(
      "La Graine Sauvage — natural wine producer in Languedoc",
    );
    expect(graineEn.title).not.toContain("Sybil");
    expect(graineEn.byline).toBe("Axel Samuelson, founder of PACT");
    expect(graineEn.byline).not.toMatch(/^By /);
  });

  it("avoids forbidden sulphite and jargon phrases", () => {
    for (const [slug, profile] of Object.entries(
      PRODUCER_PROFILE_CONTENT_BY_SLUG,
    )) {
      for (const locale of ["sv", "en"] as const) {
        const copy = profile[locale];
        const blob = [
          copy.intro,
          copy.farming,
          copy.winemaking,
          copy.certification,
          ...copy.faqs.flatMap((faq) => [faq.question, faq.answer]),
        ]
          .join("\n")
          .toLowerCase();
        for (const phrase of FORBIDDEN_PHRASES) {
          expect(blob, `${slug} ${locale}`).not.toContain(phrase);
        }
      }
    }
  });

  it("does not call Clos Fantine or La Graine Sauvage wines organically certified", () => {
    for (const slug of ["clos-fantine", "la-graine-sauvage"]) {
      const profile = getProducerProfileContent(slug)!;
      expect(profile.schemaHasCertification).toBe(false);
      for (const locale of ["sv", "en"] as const) {
        const copy = profile[locale];
        expect(copy.certification?.toLowerCase()).toContain(
          locale === "sv"
            ? "vinet är inte ekologiskt certifierat"
            : "the wine is not organically certified",
        );
        expect(copy.farming.toLowerCase()).not.toMatch(
          /ekologisk|organically certified|organic certified/,
        );
        const organicFaq = copy.faqs.find((faq) =>
          /ekologiskt certifierat|organically certified/i.test(faq.question),
        );
        expect(organicFaq?.answer.toLowerCase().startsWith("nej") ||
          organicFaq?.answer.toLowerCase().startsWith("no")).toBe(true);
      }
    }
  });

  it("emits FAQPage JSON-LD only for on-page questions", () => {
    const copy = getProducerProfileLocaleContent("thomas-chany", "sv")!;
    const faqLd = buildGuideFaqPageJsonLd([...copy.faqs]);
    expect(faqLd?.["@type"]).toBe("FAQPage");
    const names = (
      faqLd?.mainEntity as Array<{ name: string; acceptedAnswer: { text: string } }>
    ).map((item) => item.name);
    expect(names).toEqual(copy.faqs.map((faq) => faq.question));
    const answers = (
      faqLd?.mainEntity as Array<{ acceptedAnswer: { text: string } }>
    ).map((item) => item.acceptedAnswer.text);
    expect(answers).toEqual(
      copy.faqs.map((faq) => articleLinkText(faq.answer)),
    );
  });

  it("adds hasCertification only for organic_certified profile producers", () => {
    const withCert = buildProducerWineryJsonLd(
      {
        name: "Thomas Chany",
        region: "Languedoc",
        subregion: "Saint-Chinian",
        country: "FR",
        founded_year: 2016,
        bio_short: "Intro",
        pageUrl: "https://pactwines.com/producenter/thomas-chany",
        certification: "organic_certified",
        certification_verified_url:
          "https://certificat.ecocert.com/entreprise/146337BD-3616-4974-A3C2-D57CD5DAE871",
        includeHasCertification: true,
      },
      [],
      "produkt",
    );
    expect(withCert).toHaveProperty("hasCertification");

    const withoutCert = buildProducerWineryJsonLd(
      {
        name: "Clos Fantine",
        region: "Languedoc",
        subregion: "Faugères",
        country: "FR",
        founded_year: 1996,
        bio_short: "Intro",
        pageUrl: "https://pactwines.com/producenter/clos-fantine",
        certification: null,
        certification_verified_url:
          "https://certifie.bureauveritas.fr/organisme/55343",
        includeHasCertification: false,
      },
      [],
      "produkt",
    );
    expect(withoutCert).not.toHaveProperty("hasCertification");
  });
});

describe("organic wine label exclusions", () => {
  it("excludes Clos Fantine, La Graine Sauvage and Mangourass 2022", () => {
    expect(
      wineExcludesOrganicLabel({
        producerSlug: "clos-fantine",
        wineHandle: "courtiol-2022",
      }),
    ).toBe(true);
    expect(
      wineExcludesOrganicLabel({
        producerName: "La Graine Sauvage",
        wineHandle: "rocalhas-2020",
      }),
    ).toBe(true);
    expect(
      wineExcludesOrganicLabel({
        producerName: "Thomas Chany",
        wineHandle: "mangourass-2022",
      }),
    ).toBe(true);
    expect(
      wineExcludesOrganicLabel({
        producerName: "Thomas Chany",
        wineHandle: "matiere-noire-2024",
      }),
    ).toBe(false);
  });

  it("strips organic_certified farming for excluded wines", () => {
    expect(
      publicFarmingValueForDisplay("organic_certified", {
        wineHandle: "mangourass-2022",
        producerName: "Thomas Chany",
      }),
    ).toBeNull();
    expect(
      publicFarmingValueForDisplay("organic_certified", {
        producerSlug: "clos-fantine",
      }),
    ).toBeNull();
    expect(
      publicFarmingValueForDisplay("organic_certified", {
        producerName: "Thomas Chany",
        wineHandle: "les-tremieres-2024",
      }),
    ).toBe("organic_certified");
  });

  it("keeps Fantine / Graine / Mangourass out of the organic shop filter", () => {
    expect(
      productQualifiesForOrganicShopFilter(
        wine({
          id: "1",
          title: "Courtiol",
          handle: "courtiol-2022",
          farming: "organic_certified",
          producerName: "Clos Fantine",
          producerCertificationVerifiedUrl:
            "https://certifie.bureauveritas.fr/organisme/55343",
        }),
      ),
    ).toBe(false);
    expect(
      productQualifiesForOrganicShopFilter(
        wine({
          id: "2",
          title: "Mangourass",
          handle: "mangourass-2022",
          farming: "organic_certified",
          producerName: "Thomas Chany",
          producerCertificationVerifiedUrl:
            "https://certificat.ecocert.com/entreprise/146337BD-3616-4974-A3C2-D57CD5DAE871",
        }),
      ),
    ).toBe(false);
  });
});
