import type { AppLocale } from "@/lib/i18n/locale";

export type ProducerProfileFaq = {
  question: string;
  answer: string;
};

export type ProducerProfileLocaleContent = {
  /** Exact document title body (before `| PACT Wines` template). */
  title: string;
  /** Exact meta description (≤155). */
  metaDescription: string;
  intro: string;
  byline: string;
  municipality: string | null;
  /** Area / appellation label shown as Område / Area. */
  area: string | null;
  /** Certification prose with optional markdown link; omitted when null. */
  certification: string | null;
  farming: string;
  winemaking: string;
  faqs: readonly ProducerProfileFaq[];
  sourceLine: string;
  belowGridLink: { href: string; label: string };
};

export type ProducerProfileContent = {
  /** When true, Winery JSON-LD may emit hasCertification (Chany, del Ranq). */
  schemaHasCertification: boolean;
  /** Override founded year when content supplies it; null omits the field. */
  foundedYear: number | null;
  /** Override website URL; null omits the field. */
  websiteUrl: string | null;
  sv: ProducerProfileLocaleContent;
  en: ProducerProfileLocaleContent;
};

const BYLINE_SV = "Av Axel Samuelson, grundare av PACT";
/** EN byline without leading "By" (Inès PR358 review). */
const BYLINE_EN = "Axel Samuelson, founder of PACT";

const SOURCE_SV =
  "Uppgifterna om odling, vinifikation och tillsatser kommer från producenten.";
const SOURCE_EN =
  "Details on farming, winemaking and additives come from the producer.";

const LANGUEDOC_LINK_SV = {
  href: "/vin/naturvin-languedoc",
  label: "Fler naturviner från Languedoc",
} as const;

const LANGUEDOC_LINK_EN = {
  href: "/wine/languedoc-natural-wine",
  label: "More natural wines from Languedoc",
} as const;

/**
 * Approved v4.1 producer profiles (admin_tasks 9f683621).
 * Customer-facing copy is exact — do not rewrite.
 */
export const PRODUCER_PROFILE_CONTENT_BY_SLUG: Record<
  string,
  ProducerProfileContent
> = {
  "thomas-chany": {
    schemaHasCertification: true,
    foundedYear: 2016,
    websiteUrl: "https://www.domainethomaschany.fr",
    sv: {
      title: "Thomas Chany — naturvinproducent i Languedoc",
      metaDescription:
        "Thomas Chany odlar 2,2 hektar i Puisserguier i Saint-Chinian. Han odlar främst Carignan, plus Muscat och Grenache. Vinerna kommer direkt från producenten.",
      intro:
        "Thomas Chany odlar 2,2 hektar i Puisserguier i Saint-Chinian-området i Languedoc. Han började med en Carignan-parcell när han var 20 år. Vinerna hos PACT kommer direkt från producenten.",
      byline: BYLINE_SV,
      municipality: "Puisserguier",
      area: "Saint-Chinian",
      certification:
        "ekologiskt certifierad (årgång 2024 och 2025), Ecocert ([certifikat](https://certificat.ecocert.com/entreprise/146337BD-3616-4974-A3C2-D57CD5DAE871))",
      farming:
        "Efter en vinodlingsutbildning praktiserade Thomas hos Yannick Pelletier och Luc Bettoni. Gårdens 2,2 hektar ligger på tre lägen i Puisserguier. Carignan är den främsta druvan, tillsammans med Muscat och Grenache. Marken är kalkrik.",
      winemaking:
        "Jäsningen sker med naturlig jäst. Matière Noire 2024 är ett blanc de noirs: Grenache Noir som pressas och jäses som ett vitt vin. Les Tremières 2024 är ett [orange vin](/guider/vad-ar-orange-vin) på Terret Gris och Muscat. De viner som säljs här görs utan tillsatser och får enligt producenten inga tillsatta sulfiter.",
      faqs: [
        {
          question: "Var ligger Thomas Chanys vingård?",
          answer:
            "Den ligger i Puisserguier i Saint-Chinian-området i Languedoc.",
        },
        {
          question: "Vilka druvor odlar han?",
          answer: "Han odlar främst Carignan, plus Muscat och Grenache.",
        },
        {
          question: "Är vinerna ekologiskt certifierade?",
          answer:
            "Ja. Ecocert-certifikatet omfattar årgång 2024 och 2025. Mangourass 2022 ingår inte i certifikatet.",
        },
      ],
      sourceLine: SOURCE_SV,
      belowGridLink: LANGUEDOC_LINK_SV,
    },
    en: {
      title: "Thomas Chany — natural wine producer in Languedoc",
      metaDescription:
        "Thomas Chany farms 2.2 hectares in Puisserguier, Saint-Chinian. He grows mainly Carignan, plus Muscat and Grenache. Wines come directly from the producer.",
      intro:
        "Thomas Chany farms 2.2 hectares in Puisserguier, in the Saint-Chinian area of Languedoc. He began with a Carignan parcel at the age of 20. The wines at PACT come directly from the producer.",
      byline: BYLINE_EN,
      municipality: "Puisserguier",
      area: "Saint-Chinian",
      certification:
        "organically certified (2024 and 2025 vintages), Ecocert ([certificate](https://certificat.ecocert.com/entreprise/146337BD-3616-4974-A3C2-D57CD5DAE871))",
      farming:
        "After a viticulture course, Thomas trained with Yannick Pelletier and Luc Bettoni. The 2.2 hectares are spread across three sites in Puisserguier. Carignan is the main grape, with Muscat and Grenache. The soils are limestone-rich.",
      winemaking:
        "Fermentation uses native yeast. Matière Noire 2024 is a blanc de noirs: Grenache Noir pressed and fermented as a white wine. Les Tremières 2024 is an [orange wine](/guides/what-is-orange-wine) from Terret Gris and Muscat. The wines sold here are made without additives and, according to the producer, receive no added sulphites.",
      faqs: [
        {
          question: "Where is Thomas Chany's vineyard?",
          answer:
            "It is in Puisserguier, in the Saint-Chinian area of Languedoc.",
        },
        {
          question: "Which grapes does he grow?",
          answer: "He grows mainly Carignan, plus Muscat and Grenache.",
        },
        {
          question: "Are the wines organically certified?",
          answer:
            "Yes. The Ecocert certificate covers the 2024 and 2025 vintages. Mangourass 2022 is not included in the certificate.",
        },
      ],
      sourceLine: SOURCE_EN,
      belowGridLink: LANGUEDOC_LINK_EN,
    },
  },

  "chateau-del-ranq": {
    schemaHasCertification: true,
    foundedYear: null,
    websiteUrl: "https://www.chateaudelranq.fr",
    sv: {
      title: "Château del Ranq — naturvinproducent i Languedoc",
      metaDescription:
        "Laure och Sébastien gör vin på Château del Ranq i Claret, Pic Saint-Loup, på kalkrika jordar. Vinerna kommer direkt från producenten.",
      intro:
        "Laure och Sébastien driver Château del Ranq i Claret i Pic Saint-Loup, norr om Montpellier. Jordarna är kalkrika. Vinerna hos PACT kommer direkt från producenten.",
      byline: BYLINE_SV,
      municipality: "Claret",
      area: "Pic Saint-Loup, Hérault",
      certification:
        "ekologiskt certifierad, Ecocert ([certifikat](https://certificat.ecocert.com/entreprise/AFDCFE26-888A-48A7-8DE2-CB744BE55D31))",
      farming:
        "Pic Saint-Loup ligger i ett högre, bergigare läge än de varmaste delarna av Languedoc. Jordarna är kalkrika. Beroende på cuvée förekommer kalklera, märgel och alluvioner.",
      winemaking:
        "La Vertu 2023 är en [pet nat](/guider/vad-ar-pet-nat) rosé på Mourvèdre, Vin de France. Blanc de Noir 2024 är ett vitt vin på 100 % Cinsault. La Cadène 2024 är ett vitt vin på Sauvignon Blanc, jäst och lagrat i fat ett år på jästfällningen. De viner som säljs här görs utan tillsatser.",
      faqs: [
        {
          question: "Var ligger Pic Saint-Loup?",
          answer: "Pic Saint-Loup ligger norr om Montpellier i Languedoc.",
        },
        {
          question: "Vad är en blanc de noirs?",
          answer:
            "Ett blanc de noirs är ett vitt vin gjort på blå druvor, där skalen inte får ge färg åt vinet.",
        },
        {
          question: "Gör Château del Ranq mousserande vin?",
          answer:
            "Ja. La Vertu 2023 är en pet nat-rosé på Mourvèdre.",
        },
      ],
      sourceLine: SOURCE_SV,
      belowGridLink: LANGUEDOC_LINK_SV,
    },
    en: {
      title: "Château del Ranq — natural wine producer in Languedoc",
      metaDescription:
        "Laure and Sébastien make wine at Château del Ranq in Claret, Pic Saint-Loup, on limestone-rich soils. The wines come directly from the producer.",
      intro:
        "Laure and Sébastien run Château del Ranq in Claret, in Pic Saint-Loup, north of Montpellier. The soils are limestone-rich. The wines at PACT come directly from the producer.",
      byline: BYLINE_EN,
      municipality: "Claret",
      area: "Pic Saint-Loup, Hérault",
      certification:
        "organically certified, Ecocert ([certificate](https://certificat.ecocert.com/entreprise/AFDCFE26-888A-48A7-8DE2-CB744BE55D31))",
      farming:
        "Pic Saint-Loup sits higher and in more mountainous country than the warmest parts of Languedoc. The soils are limestone-rich. Depending on the cuvée, they include clay-limestone, marl and alluvial deposits.",
      winemaking:
        "La Vertu 2023 is a [pet nat](/guides/what-is-pet-nat) rosé from Mourvèdre, Vin de France. Blanc de Noir 2024 is a white wine from 100% Cinsault. La Cadène 2024 is a white Sauvignon Blanc, fermented and aged in barrel for a year on the lees. The wines sold here are made without additives.",
      faqs: [
        {
          question: "Where is Pic Saint-Loup?",
          answer: "Pic Saint-Loup is north of Montpellier in Languedoc.",
        },
        {
          question: "What is a blanc de noirs?",
          answer:
            "A blanc de noirs is a white wine made from dark-skinned grapes, without taking colour from the skins.",
        },
        {
          question: "Does Château del Ranq make sparkling wine?",
          answer:
            "Yes. La Vertu 2023 is a pet nat rosé from Mourvèdre.",
        },
      ],
      sourceLine: SOURCE_EN,
      belowGridLink: LANGUEDOC_LINK_EN,
    },
  },

  "clos-fantine": {
    schemaHasCertification: false,
    foundedYear: 1996,
    websiteUrl: null,
    sv: {
      title: "Clos Fantine — naturvinproducent i Languedoc",
      metaDescription:
        "Syskonen Andrieu odlar 25 hektar i Cabrerolles i Faugères, på skifferjord. Vinerna kommer direkt från producenten.",
      intro:
        "Carole, Corine och Olivier Andrieu driver Clos Fantine i Cabrerolles i Faugères. De tog över efter sin far i mitten av 1990-talet och odlar 25 hektar. Vinerna hos PACT kommer direkt från producenten.",
      byline: BYLINE_SV,
      municipality: "Cabrerolles",
      area: "Faugères",
      certification:
        "Gårdens druvodling är certifierad av Bureau Veritas ([certifikat](https://certifie.bureauveritas.fr/organisme/55343)). Vinet är inte ekologiskt certifierat.",
      farming:
        "Marken är skifferjord, typisk för Faugères. Carignan står för ungefär 40 procent av planteringarna, Grenache och Mourvèdre för 20 procent vardera, Syrah och Cinsault för 10 procent vardera. En del Carignan-stockar är omkring hundra år gamla.",
      winemaking:
        "Vinerna klaras inte och filtreras inte, och får enligt producenten inga tillsatta sulfiter.",
      faqs: [
        {
          question: "Vilka druvor odlar Clos Fantine?",
          answer:
            "Clos Fantine odlar mest Carignan, därefter Grenache, Mourvèdre, Syrah och Cinsault.",
        },
        {
          question: "Är vinet ekologiskt certifierat?",
          answer:
            "Nej. Gårdens druvodling är certifierad av Bureau Veritas. Vinet är inte ekologiskt certifierat.",
        },
        {
          question: "Var ligger gården?",
          answer: "Gården ligger i Cabrerolles i Faugères, Languedoc.",
        },
      ],
      sourceLine: SOURCE_SV,
      belowGridLink: LANGUEDOC_LINK_SV,
    },
    en: {
      title: "Clos Fantine — natural wine producer in Languedoc",
      metaDescription:
        "The Andrieu siblings farm 25 hectares in Cabrerolles, Faugères, on schist. The wines come directly from the producer.",
      intro:
        "Carole, Corine and Olivier Andrieu run Clos Fantine in Cabrerolles, Faugères. They took over from their father in the mid-1990s and farm 25 hectares. The wines at PACT come directly from the producer.",
      byline: BYLINE_EN,
      municipality: "Cabrerolles",
      area: "Faugères",
      certification:
        "The estate's grape growing is certified by Bureau Veritas ([certificate](https://certifie.bureauveritas.fr/organisme/55343)). The wine is not organically certified.",
      farming:
        "The soils are schist, typical of Faugères. Carignan accounts for about 40% of the plantings, Grenache and Mourvèdre 20% each, and Syrah and Cinsault 10% each. Some Carignan vines are around a hundred years old.",
      winemaking:
        "The wines are not fined or filtered, and, according to the producer, receive no added sulphites.",
      faqs: [
        {
          question: "Which grapes does Clos Fantine grow?",
          answer:
            "Clos Fantine grows mainly Carignan, then Grenache, Mourvèdre, Syrah and Cinsault.",
        },
        {
          question: "Is the wine organically certified?",
          answer:
            "No. The estate's grape growing is certified by Bureau Veritas. The wine is not organically certified.",
        },
        {
          question: "Where is the estate?",
          answer: "The estate is in Cabrerolles, Faugères, Languedoc.",
        },
      ],
      sourceLine: SOURCE_EN,
      belowGridLink: LANGUEDOC_LINK_EN,
    },
  },

  "la-graine-sauvage": {
    schemaHasCertification: false,
    foundedYear: 2015,
    websiteUrl: null,
    sv: {
      title: "La Graine Sauvage — naturvinproducent i Languedoc",
      metaDescription:
        "Sybil Baldassarre gör vita viner i Cabrerolles i Faugères, på tre hektar skifferjord på 450 meters höjd. Vinerna kommer direkt från producenten.",
      intro:
        "Sybil Baldassarre, vinmakare från Italien, etablerade La Graine Sauvage i Cabrerolles i Faugères 2015. Gården är inriktad på vita viner. Vinerna hos PACT kommer direkt från producenten.",
      byline: BYLINE_SV,
      municipality: "Cabrerolles",
      area: "Faugères",
      certification:
        "Gårdens druvodling är certifierad av Bureau Veritas ([certifikat](https://certifie.bureauveritas.fr/organisme/137915)). Vinet är inte ekologiskt certifierat.",
      farming:
        "Gården ligger på 450 meters höjd i Parc Naturel Régional du Haut-Languedoc, i sydostläge. Tre hektar stockar växer på spräckt skifferjord. Druvorna är Grenache Blanc, Vermentino, Roussanne och Marsanne. Namnet Rocalhas syftar på de spräckta klipphällarna i parcellerna.",
      winemaking:
        "Varje druva skördas för hand och vinifieras för sig, med naturlig jäst. Leno Dolce Sole 2022 är ett [orange vin](/guider/vad-ar-orange-vin) på Marsanne, Roussanne och Vermentino. Sybil samarbetar sedan 2019 med INRA kring äldre vita druvsorter i området. De viner som säljs här görs utan tillsatser och får enligt producenten inga tillsatta sulfiter.",
      faqs: [
        {
          question: "Var ligger La Graine Sauvage?",
          answer:
            "La Graine Sauvage ligger i Cabrerolles i Faugères, på 450 meters höjd.",
        },
        {
          question: "Vilka druvor används?",
          answer:
            "Druvorna är Grenache Blanc, Vermentino, Roussanne och Marsanne.",
        },
        {
          question: "Är vinet ekologiskt certifierat?",
          answer:
            "Nej. Gårdens druvodling är certifierad av Bureau Veritas. Vinet är inte ekologiskt certifierat.",
        },
      ],
      sourceLine: SOURCE_SV,
      belowGridLink: LANGUEDOC_LINK_SV,
    },
    en: {
      title: "La Graine Sauvage — natural wine producer in Languedoc",
      metaDescription:
        "Sybil Baldassarre makes white wines in Cabrerolles, Faugères, on three hectares of schist at 450 metres. The wines come directly from the producer.",
      intro:
        "Sybil Baldassarre, a winemaker from Italy, established La Graine Sauvage in Cabrerolles, Faugères, in 2015. The estate is devoted to white wines. The wines at PACT come directly from the producer.",
      byline: BYLINE_EN,
      municipality: "Cabrerolles",
      area: "Faugères",
      certification:
        "The estate's grape growing is certified by Bureau Veritas ([certificate](https://certifie.bureauveritas.fr/organisme/137915)). The wine is not organically certified.",
      farming:
        "The estate sits at 450 metres in the Parc Naturel Régional du Haut-Languedoc, facing south-east. Three hectares of vines grow on fractured schist. The grapes are Grenache Blanc, Vermentino, Roussanne and Marsanne. The name Rocalhas refers to the fractured rock on the parcels.",
      winemaking:
        "Each grape is harvested by hand and vinified separately, with native yeast. Leno Dolce Sole 2022 is an [orange wine](/guides/what-is-orange-wine) from Marsanne, Roussanne and Vermentino. Sybil has worked with INRA since 2019 on older white grape varieties in the area. The wines sold here are made without additives and, according to the producer, receive no added sulphites.",
      faqs: [
        {
          question: "Where is La Graine Sauvage?",
          answer:
            "La Graine Sauvage is in Cabrerolles, Faugères, at 450 metres.",
        },
        {
          question: "Which grapes are used?",
          answer:
            "The grapes are Grenache Blanc, Vermentino, Roussanne and Marsanne.",
        },
        {
          question: "Is the wine organically certified?",
          answer:
            "No. The estate's grape growing is certified by Bureau Veritas. The wine is not organically certified.",
        },
      ],
      sourceLine: SOURCE_EN,
      belowGridLink: LANGUEDOC_LINK_EN,
    },
  },
};

export function getProducerProfileContent(
  slug: string,
): ProducerProfileContent | null {
  const normalized = slug.trim().toLowerCase();
  return PRODUCER_PROFILE_CONTENT_BY_SLUG[normalized] ?? null;
}

export function getProducerProfileLocaleContent(
  slug: string,
  locale: AppLocale,
): ProducerProfileLocaleContent | null {
  const profile = getProducerProfileContent(slug);
  if (!profile) return null;
  return locale === "en" ? profile.en : profile.sv;
}
