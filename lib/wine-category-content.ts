import type { AppLocale } from "@/lib/i18n/locale";
import type { WineCategory } from "@/lib/wine-category-types";
import { WINE_REGION_CATEGORY_CONTENT } from "@/lib/wine-region-category-content";
import {
  WINE_REGIONS,
  wineRegionPageH1,
  wineRegionPageMetaDescription,
  wineRegionPageTitle,
} from "@/lib/wine-regions";

/** Optional editorial fields merged onto resolved shop categories. */
export type WineCategoryContentOverride = Partial<
  Pick<
    WineCategory,
    | "h1"
    | "description"
    | "descriptionLink"
    | "longDescription"
    | "tastingProfile"
    | "foodPairing"
    | "aboutText"
    | "contentHeading"
    | "title"
    | "metaDescription"
    | "faq"
  >
>;

function regionLocaleCopy(
  region: (typeof WINE_REGIONS)[number],
  locale: AppLocale,
): WineCategoryContentOverride {
  const copy = WINE_REGION_CATEGORY_CONTENT[region.slug]?.[locale];
  if (copy) {
    return {
      h1: copy.h1,
      title: copy.title,
      metaDescription: copy.metaDescription,
      description: copy.description,
      contentHeading: copy.contentHeading,
      longDescription: copy.longDescription,
      faq: copy.faq,
    };
  }
  return {
    h1: wineRegionPageH1(region, locale),
    title: wineRegionPageTitle(region, locale),
    metaDescription: wineRegionPageMetaDescription(region, locale),
    description: "",
  };
}

/** Region PLP copy. Champagne and Alsace keep the short fallback. */
function regionShopContentOverrides(): Record<
  string,
  Partial<Record<AppLocale, WineCategoryContentOverride>>
> {
  const overrides: Record<
    string,
    Partial<Record<AppLocale, WineCategoryContentOverride>>
  > = {};
  for (const region of WINE_REGIONS) {
    overrides[`naturvin-${region.slug}`] = {
      sv: regionLocaleCopy(region, "sv"),
    };
    overrides[region.enSlug] = {
      en: regionLocaleCopy(region, "en"),
    };
  }
  return overrides;
}

/** Editorial overrides keyed by slug; locale nested under each slug. */
export const WINE_CATEGORY_CONTENT_OVERRIDES: Record<
  string,
  Partial<Record<AppLocale, WineCategoryContentOverride>>
> = {
  ...regionShopContentOverrides(),
  "biodynamiskt-vin": {
    sv: {
      title: "Biodynamiskt vin i Sverige | PACT Wines",
      metaDescription:
        "Köp biodynamiskt vin online från producenter som odlar biodynamiskt. Hemleverans i hela Sverige.",
      description:
        "Biodynamiskt vin kommer från vingårdar som odlas efter biodynamiska principer: ekologisk odling utan syntetiska bekämpningsmedel, med egna preparat och en odlingskalender. Kända certifieringar är Demeter och Biodyvin. Biodynamiskt säger hur druvorna odlas. Hur mycket som tillsätts i källaren varierar mellan producenter, så biodynamiskt vin är inte automatiskt naturvin. Här visar vi viner där producenten anger biodynamisk odling. Vi levererar i hela Sverige, på delad pall eller direkt hem.",
      contentHeading: "Om biodynamiskt vin",
      longDescription:
        "Biodynamiskt vin bygger på en helhetssyn av vingården som levande ekosystem — inte bara att undvika kemiska medel, utan att aktivt stärka jordhälsa, biodiversitet och balans mellan jord, planta och djur. Odlingsmetoden följer ofta biodynamiska principer: kompostpreparat, dynamiska sprayningar och skörd som planeras efter vingårdens rytm snarare än enbart kalendern.\n\nSkillnaden mot ekologiskt vin ligger i metoden. Ekologiskt fokuserar på vad du inte får använda; biodynamiskt lägger till en aktiv vingårdsfilosofi där jorden, stockarna och till och med månfaserna är en del av besluten. I Languedoc har biodynamisk odling blivit särskilt stark bland små, oberoende producenter som redan arbetar med låga skördar och minimal intervention i källaren.\n\nDu köper flaskor online, och när pallen stänger skickas vinet hem till dig.",
      tastingProfile: [
        "Producenten arbetar biodynamiskt",
        "Tydlig platskaraktär och mineralitet",
        "Låga skördar och manuellt vingårdsarbete",
        "Rött, vitt och orange från Languedoc",
        "Leverans i hela Sverige",
      ],
      foodPairing:
        "Biodynamiskt vin från Languedoc passar till medelhavsmat — grillat lamm, ratatouille, svamp, chark och mogna ostar. Lättare röda och orangeviner kan serveras något svalare; fylligare röda till långkok och grytor.",
      aboutText:
        "Biodynamiskt vin från producenter som arbetar biodynamiskt, med leverans i hela Sverige.",
      faq: [
        {
          question: "Vad är biodynamiskt vin?",
          answer:
            "Biodynamiskt vin odlas enligt en helhetssyn på vingården som levande ekosystem, ofta enligt biodynamiska principer. Utöver att undvika syntetiska medel används kompostpreparat och arbete som följer vingårdens rytm. Läs mer om skillnaden mot [ekologiskt vin](/vin/ekologiskt-vin) och [naturvin](/guider/vad-ar-naturvin).",
        },
        {
          question: "Är biodynamiskt vin samma sak som naturvin?",
          answer:
            "Nej. Biodynamiskt handlar främst om hur druvorna odlas. Naturvin ställer krav både i vingård och källare, med vild jäsning och få eller inga tillsatser. Många producenter gör båda, men det är två olika begrepp.",
        },
        {
          question: "Hur köper jag biodynamiskt vin hos PACT?",
          answer:
            "Du köper flaskor online. När pallen stänger skickas vinet med hemleverans. Se också vårt urval av [orange vin](/vin/orange-naturvin).",
        },
      ],
    },
  },
  "biodynamic-wine": {
    en: {
      title: "Biodynamic Wine in Sweden | PACT Wines",
      metaDescription:
        "Buy biodynamic wine online with home delivery across Sweden. Producers who farm biodynamically — without middlemen via PACT.",
      contentHeading: "About biodynamic wine",
      longDescription:
        "Biodynamic wine is built on seeing the vineyard as a living ecosystem — not just avoiding chemicals, but actively strengthening soil health, biodiversity and balance between soil, plant and animal life. The method often follows biodynamic principles: compost preparations, dynamic sprays and harvest timed to the vineyard's rhythms rather than the calendar alone.\n\nThe difference from organic wine is in the approach. Organic focuses on what you cannot use; biodynamic adds an active vineyard philosophy where soil, vines and even lunar phases inform decisions. In Languedoc, biodynamic farming has become especially strong among small, independent producers already working with low yields and minimal cellar intervention.\n\nYou buy bottles online, and when the pallet closes the wine ships to your door.",
      tastingProfile: [
        "The producer farms biodynamically",
        "Clear sense of place and minerality",
        "Low yields and manual vineyard work",
        "Red, white and orange from Languedoc",
        "Delivery across Sweden",
      ],
      foodPairing:
        "Biodynamic wine from Languedoc suits Mediterranean food — grilled lamb, ratatouille, mushrooms, charcuterie and mature cheeses. Lighter reds and orange wines can be served slightly chilled; fuller reds with slow-cooked dishes and stews.",
      aboutText:
        "Biodynamic wine from producers who farm biodynamically, with delivery across Sweden.",
      faq: [
        {
          question: "What is biodynamic wine?",
          answer:
            "Biodynamic wine is grown with a whole-farm view of the vineyard as a living ecosystem, often according to biodynamic principles. Beyond avoiding synthetic inputs, growers use compost preparations and work with the vineyard's rhythms. See also [organic wine](/wine/organic-wine) and [what natural wine is](/guides/what-is-natural-wine).",
        },
        {
          question: "Is biodynamic wine the same as natural wine?",
          answer:
            "No. Biodynamic mainly describes how grapes are grown. Natural wine sets rules in both vineyard and cellar, with wild fermentation and few or no additives. Many producers do both, but they are different ideas.",
        },
        {
          question: "How do I buy biodynamic wine from PACT?",
          answer:
            "You buy bottles online. When the pallet closes the wine ships with home delivery. See also our [orange wine](/wine/orange-natural-wine) selection.",
        },
      ],
    },
  },
  "ekologiskt-vin": {
    sv: {
      title: "Ekologiskt vin i Sverige | PACT Wines",
      metaDescription:
        "Köp ekologiskt vin online med hemleverans i hela Sverige. EU-certifierade producenter.",
      contentHeading: "Om ekologiskt vin",
      longDescription:
        "Ekologiskt vin innebär att druvorna odlas enligt EU:s ekologiska regler — utan syntetiska bekämpningsmedel, utan konstgödsel och med krav på jordhälsa och biodiversitet i vingården. Certifieringen (t.ex. AB-märket) gäller odlingsmetoden; i källaren får producenten fortfarande arbeta på olika sätt, från klassisk vinifiering till minimal intervention.\n\nSkillnaden mot biodynamiskt vin är tydlig: ekologiskt definierar vad som inte får användas i vingården; biodynamiskt lägger till en helhetssyn med kompostpreparat, dynamiska sprayningar och vingårdens rytm. Skillnaden mot naturvin är också viktig — naturvin ställer krav både i vingård och källare (vild jäsning, inga tillsatser), medan ekologiskt vin i första hand handlar om hur druvorna odlas. Många av våra producenter gör både och, men det är inte samma sak.\n\nAtt köpa ekologiskt vin i Sverige via Systembolaget eller importörer ger ofta begränsat urval och höga priser. Du köper flaskor online, och när pallen stänger skickas vinet hem till dig.",
      tastingProfile: [
        "EU-certifierad ekologisk odling (AB-märke)",
        "Inga syntetiska bekämpningsmedel i vingården",
        "Rött, vitt och orange från Languedoc",
        "Tydlig frukt och platskaraktär",
        "Leverans i hela Sverige",
      ],
      foodPairing:
        "Ekologiskt vin från Languedoc passar till medelhavsmat — grillat lamm, ratatouille, fisk, chark och grönsaksrätter. Lättare röda och orangeviner kan serveras något svalare; fylligare röda till grytor och ost.",
      aboutText:
        "Ekologiskt vin från certifierade producenter, med leverans i hela Sverige.",
      faq: [
        {
          question: "Vad är ekologiskt vin?",
          answer:
            "Ekologiskt vin odlas enligt EU:s ekologiska regler utan syntetiska bekämpningsmedel och konstgödsel. Certifieringen gäller vingården; i källaren kan producenten fortfarande arbeta på olika sätt. Jämför med [biodynamiskt vin](/vin/biodynamiskt-vin) och [vad naturvin är](/guider/vad-ar-naturvin).",
        },
        {
          question: "Är ekologiskt vin samma sak som naturvin?",
          answer:
            "Nej. Ekologiskt handlar om hur druvorna odlas. Naturvin ställer krav både i vingård och källare. Många flaskor hos PACT är båda, men begreppen är skilda.",
        },
        {
          question: "Hur köper jag ekologiskt vin hos PACT?",
          answer:
            "Du köper online och får hemleverans när pallen stänger. Se även [orange vin](/vin/orange-naturvin) och [biodynamiskt vin](/vin/biodynamiskt-vin).",
        },
      ],
    },
  },
  "organic-wine": {
    en: {
      title: "Organic Wine in Sweden | PACT Wines",
      metaDescription:
        "Buy organic wine online with home delivery across Sweden. EU-certified producers — without middlemen via PACT.",
      contentHeading: "About organic wine",
      longDescription:
        "Organic wine means grapes grown under EU organic rules — no synthetic pesticides, no chemical fertilisers and requirements for soil health and biodiversity in the vineyard. Certification (e.g. the EU organic logo) covers farming; in the cellar producers may still work in different ways, from classic winemaking to minimal intervention.\n\nThe difference from biodynamic wine is clear: organic defines what cannot be used in the vineyard; biodynamic adds a holistic view with compost preparations, dynamic sprays and the vineyard's rhythms. The difference from natural wine matters too — natural wine sets rules in both vineyard and cellar (wild fermentation, no additives), while organic wine primarily concerns how grapes are grown. Many of our producers do both, but they are not the same thing.\n\nBuying organic wine in Sweden through the monopoly or traditional importers often means limited choice and high prices. You buy bottles online, and when the pallet closes the wine ships to your door.",
      tastingProfile: [
        "EU-certified organic farming",
        "No synthetic pesticides in the vineyard",
        "Red, white and orange from Languedoc",
        "Clear fruit and sense of place",
        "Delivery across Sweden",
      ],
      foodPairing:
        "Organic wine from Languedoc suits Mediterranean food — grilled lamb, ratatouille, fish, charcuterie and vegetable dishes. Lighter reds and orange wines can be served slightly chilled; fuller reds with stews and cheese.",
      aboutText:
        "Organic wine from certified producers, with delivery across Sweden.",
      faq: [
        {
          question: "What is organic wine?",
          answer:
            "Organic wine is grown under EU organic rules without synthetic pesticides or chemical fertilisers. Certification covers the vineyard; cellar practice can still vary. Compare with [biodynamic wine](/wine/biodynamic-wine) and [what natural wine is](/guides/what-is-natural-wine).",
        },
        {
          question: "Is organic wine the same as natural wine?",
          answer:
            "No. Organic is about how grapes are grown. Natural wine sets rules in both vineyard and cellar. Many PACT bottles are both, but the terms are different.",
        },
        {
          question: "How do I buy organic wine from PACT?",
          answer:
            "You buy online and get home delivery when the pallet closes. See also [orange wine](/wine/orange-natural-wine) and [biodynamic wine](/wine/biodynamic-wine).",
        },
      ],
    },
  },
  "rott-naturvin": {
    sv: {
      title: "Rött naturvin: köp rött naturvin online",
      metaDescription:
        "Köp rött naturvin online från små producenter, på Carignan, Grenache och Syrah. Hemleverans i Sverige när pallen stänger.",
      description:
        "Rött naturvin görs med låg intervention: ekologiskt odlade druvor, spontanjäsning med druvornas egen jäst och lite eller inget tillsatt svavel. Här hittar du rött naturvin från små producenter i Frankrike, många från Languedoc, på druvor som Carignan, Grenache, Syrah och Cinsault. Många är ofiltrerade och kan vara lätt grumliga, det är inte ett fel. Vi levererar i hela Sverige, på delad pall eller direkt hem. Läs mer i [Vad är naturvin?](/guider/vad-ar-naturvin)",
      contentHeading: "Om rött naturvin",
      longDescription:
        "Rött naturvin är kanske den mest omedelbart tilltalande ingången till naturvinsvärlden. Utan tillsatt svavel och utan filtrering får de röda druvorna uttrycka sin fulla fruktighet — ofta med en saftighet och drickbarhet som konventionella röda viner saknar. Många röda naturviner vinifieras med kolsyremaceration, en metod som lyfter fram frukten och dämpar de hårdaste tanninerna, vilket ger viner som är lätta att tycka om direkt.\n\nI Languedoc görs rött naturvin framför allt på de klassiska sydfranska druvorna: Carignan, Grenache, Syrah, Cinsault och Mourvèdre. Stilarna spänner brett. Cinsault ger lätta, nästan svalserverade röda viner med låg tannin. Carignan från gamla stockar ger struktur och mineralitet som håller i tio år. Syrah bidrar med mörk frukt och peppar. Producenterna avgör resten — allt från Le Bouc à Trois Pattes lätta höjdlägesviner till Clos Fantines koncentrerade Faugères-röda.\n\nPå varje produktsida ser du producent, region, druvor och hur vinet är odlat. ",
      tastingProfile: [
        "Saftig, fruktdriven och ofta lättdrucken",
        "Från lätt Cinsault till strukturerad Carignan",
        "Låg eller ingen tillsatt svavel",
        "Ofta kolsyremacererad för mjukare tannin",
        "Kan serveras lätt kyld, särskilt de lättare stilarna",
      ],
      foodPairing:
        "Rött naturvin är utpräglat matvänligt. De lätta stilarna passar chark, pizza och grillad kyckling — gärna lätt kylda. De fylligare passar lammgryta, grillat rött kött och mogna ostar. Som regel: ju lättare vin, desto svalare servering.",
      aboutText:
        "Rött naturvin från små producenter, med druvor som Carignan, Grenache, Syrah och Cinsault.",
      faq: [
        {
          question: "Vad är rött naturvin?",
          answer:
            "Rött naturvin är rött vin gjort av ekologiskt eller biodynamiskt odlade druvor, jäst med vilda jästsvampar och med få eller inga tillsatser i källaren. Ingen tillsatt jäst, inget socker, ingen filtrering — på sin höjd en liten mängd svavel vid buteljering. Resultatet är ett levande vin som smakar av sin plats och årgång.",
        },
        {
          question: "Hur skiljer sig rött naturvin från vanligt rött vin?",
          answer:
            "Konventionellt rött vin får innehålla tillsatser som odlad jäst, socker, syra och högre halter svavel, och filtreras ofta för klarhet. Rött naturvin görs med minimal påverkan — druvan och platsen ska komma till uttryck utan att maskeras av tillsatser eller teknik.",
        },
        {
          question: "Hur serverar man rött naturvin?",
          answer:
            "Många röda naturviner, särskilt lätta stilar som Cinsault, vinner på att serveras lätt kylda vid 13–15°C. Fylligare röda som Carignan från gamla stockar serveras vid 15–17°C. Eftersom vinerna ofta är ofiltrerade kan lite fällning förekomma — häll försiktigt.",
        },
        {
          question: "Vilka druvor används i rött naturvin från Languedoc?",
          answer:
            "De vanligaste är Carignan, Grenache, Syrah, Cinsault och Mourvèdre. Cinsault ger lätta, saftiga viner, Carignan struktur och mineralitet, Syrah mörk frukt och peppar. Många röda naturviner är blandningar av flera druvor.",
        },
        {
          question: "Håller rött naturvin länge?",
          answer:
            "Det varierar. Lätta, fruktdrivna röda naturviner är gjorda för att drickas unga och färska. Röda naturviner från gamla stockar med mer struktur — som Carignan från Faugères — kan utvecklas i glaset och lagras i flera år.",
        },
      ],
    },
  },
  "red-natural-wine": {
    en: {
      title: "Red Natural Wine Online | PACT Wines",
      metaDescription:
        "Buy red natural wine online. Carignan, Grenache and Syrah — home delivery. Buy online and the wine is delivered to your door when the pallet closes.",
      contentHeading: "About red natural wine",
      longDescription:
        "Red natural wine is perhaps the most immediately appealing entry point into the world of natural wine. Without added sulphur and without filtration, the red grapes express their full fruitiness — often with a juiciness and drinkability that conventional reds lack. Many red natural wines are vinified with carbonic maceration, a method that brings out the fruit and softens the harshest tannins, giving wines that are easy to enjoy straight away.\n\nIn Languedoc, red natural wine is made mainly from the classic southern French grapes: Carignan, Grenache, Syrah, Cinsault and Mourvèdre. The styles range widely. Cinsault gives light, almost chillable reds with low tannin. Carignan from old vines gives structure and minerality that last ten years. Syrah contributes dark fruit and pepper. The producers decide the rest — from Le Bouc à Trois Pattes' light altitude wines to Clos Fantine's concentrated Faugères reds.\n\nEach product page shows the producer, region, grapes and how the wine is farmed. ",
      tastingProfile: [
        "Juicy, fruit-driven and often easy-drinking",
        "From light Cinsault to structured Carignan",
        "Low or no added sulphur",
        "Often carbonic-macerated for softer tannin",
        "Can be served lightly chilled, especially the lighter styles",
      ],
      foodPairing:
        "Red natural wine is highly food-friendly. The light styles suit charcuterie, pizza and grilled chicken — ideally lightly chilled. The fuller ones suit lamb stew, grilled red meat and aged cheeses. As a rule: the lighter the wine, the cooler the serving.",
      aboutText:
        "Red natural wine from small producers, with grapes such as Carignan, Grenache, Syrah and Cinsault.",
      faq: [
        {
          question: "What is red natural wine?",
          answer:
            "Red natural wine is red wine made from organically or biodynamically farmed grapes, fermented with wild yeasts and with few or no additives in the cellar. No added yeast, no sugar, no filtration — at most a small amount of sulphur at bottling. The result is a living wine that tastes of its place and vintage.",
        },
        {
          question: "How does red natural wine differ from regular red wine?",
          answer:
            "Conventional red wine can contain additives such as cultured yeast, sugar, acid and higher levels of sulphur, and is often filtered for clarity. Red natural wine is made with minimal intervention — the grape and place should come through without being masked by additives or technology.",
        },
        {
          question: "How should you serve red natural wine?",
          answer:
            "Many red natural wines, especially lighter styles like Cinsault, benefit from being served lightly chilled at 13–15°C. Fuller reds like Carignan from old vines are best at 15–17°C. Because the wines are often unfiltered, a little sediment may appear — pour carefully.",
        },
        {
          question: "Which grapes are used in red natural wine from Languedoc?",
          answer:
            "The most common are Carignan, Grenache, Syrah, Cinsault and Mourvèdre. Cinsault gives light, juicy wines, Carignan structure and minerality, Syrah dark fruit and pepper. Many red natural wines are blends of several grapes.",
        },
        {
          question: "Does red natural wine age well?",
          answer:
            "It varies. Light, fruit-driven red natural wines are made to be drunk young and fresh. Red natural wines from old vines with more structure — like Carignan from Faugères — can develop in the glass and be cellared for several years.",
        },
      ],
    },
  },
  "vitt-naturvin": {
    sv: {
      title: "Vitt naturvin online | PACT Wines",
      metaDescription:
        "Köp vitt naturvin online. Handplockade flaskor, mineralitet och skalkontakt. Hemleverans i Sverige via PACT.",
      contentHeading: "Om vitt naturvin",
      longDescription:
        "Vitt naturvin är en av de mest spännande kategorierna inom naturvinsvärlden — och en av de svåraste att göra bra. Utan tillsatt svavel att skydda de känsliga vita druvorna krävs precision i vingård och källare. De producenter som lyckas gör viner med en textur, salinitet och mineralitet som konventionella vita viner sällan når.\n\nI Languedoc görs vitt naturvin ofta med skalkontakt eller oxidativa metoder som ger vinerna kropp och komplexitet. Druvor som Grenache Blanc, Vermentino, Roussanne och Marsanne trivs i det varma klimatet men behåller sin friskhet hos rätt producent — som Sybil Baldassarre på La Graine Sauvage, vars vita viner från 450 meters höjd i Faugères hör till de mest omskrivna i Languedoc.\n\nVårt urval av vita naturviner är litet och handplockat. Vi tar bara in viner som vi själva vill dricka.",
      tastingProfile: [
        "Textur och kropp, ofta med skalkontakt",
        "Salinitet och mineralitet",
        "Gula stenfrukter, örter, ibland oxidativa toner",
        "Låg eller ingen tillsatt svavel",
        "Litet, handplockat urval",
      ],
      foodPairing:
        "Vitt naturvin med kropp passar rejäl mat — fet fisk, skaldjur i gräddsås, kyckling och medelhavsgrönsaker. De med skalkontakt klarar även kryddstark mat och hårdostar. Servera inte för kallt, då tappar man texturen.",
      aboutText:
        "Ett handplockat urval vita naturviner från producenter som Sybil Baldassarre.",
      faq: [
        {
          question: "Vad är vitt naturvin?",
          answer:
            "Vitt naturvin är vitt vin gjort av ekologiskt eller biodynamiskt odlade druvor, jäst med vilda jästsvampar och med få eller inga tillsatser. Utan tillsatt svavel att skydda de känsliga vita druvorna krävs stor precision av producenten — men resultatet är viner med textur, salinitet och mineralitet som konventionella vita viner sällan når.",
        },
        {
          question: "Varför är vitt naturvin ofta grumligt?",
          answer:
            "Vitt naturvin filtreras oftast inte, vilket gör att naturliga jästrester och partiklar kan finnas kvar i flaskan. Grumligheten är helt ofarlig och ses av många som ett kvalitetstecken — det betyder att vinet inte har manipulerats i onödan.",
        },
        {
          question: "Vad är skillnaden mellan vitt naturvin och orange vin?",
          answer:
            "Båda görs av vita druvor, men orange vin jäser tillsammans med skalen — ibland i månader — vilket ger bärnstensfärg, tanniner och en helt annan smakprofil. Vitt naturvin pressas som regel utan lång skalkontakt och behåller en ljusare, friskare stil.",
        },
        {
          question: "Hur serverar man vitt naturvin?",
          answer:
            "Servera vid 10–12 grader — inte iskallt, då försvinner texturen och komplexiteten. Vita naturviner med kropp och skalkontakt kan gärna serveras något varmare, runt 12 grader, och passar rejäl mat som fet fisk, kyckling och mjuka ostar.",
        },
      ],
    },
  },
  "white-natural-wine": {
    en: {
      title: "White Natural Wine Online | PACT Wines",
      metaDescription:
        "Buy white natural wine online. Hand-picked bottles — minerality and skin contact. Home delivery in Sweden via PACT.",
      contentHeading: "About white natural wine",
      longDescription:
        "White natural wine is one of the most exciting categories in the natural wine world — and one of the hardest to do well. Without added sulphur to protect the delicate white grapes, precision is required in the vineyard and cellar. The producers who succeed make wines with a texture, salinity and minerality that conventional whites rarely reach.\n\nIn Languedoc, white natural wine is often made with skin contact or oxidative methods that give the wines body and complexity. Grapes like Grenache Blanc, Vermentino, Roussanne and Marsanne thrive in the warm climate but keep their freshness with the right producer — like Sybil Baldassarre at La Graine Sauvage, whose white wines from 450 metres altitude in Faugères are among the most written-about in Languedoc.\n\nOur selection of white natural wines is small and hand-picked. We only bring in wines we want to drink ourselves.",
      tastingProfile: [
        "Texture and body, often with skin contact",
        "Salinity and minerality",
        "Yellow stone fruit, herbs, sometimes oxidative notes",
        "Low or no added sulphur",
        "Small, hand-picked selection",
      ],
      foodPairing:
        "White natural wine with body suits substantial food — oily fish, shellfish in cream sauce, chicken and Mediterranean vegetables. Those with skin contact also handle spiced food and hard cheeses. Do not serve too cold, or you lose the texture.",
      aboutText:
        "A hand-picked selection of white natural wines from producers such as Sybil Baldassarre.",
      faq: [
        {
          question: "What is white natural wine?",
          answer:
            "White natural wine is white wine made from organically or biodynamically farmed grapes, fermented with wild yeasts and with few or no additives. Without added sulphur to protect the delicate white grapes, the producer needs great precision — but the result is wines with texture, salinity and minerality that conventional whites rarely reach.",
        },
        {
          question: "Why is white natural wine often cloudy?",
          answer:
            "White natural wine is usually unfiltered, so natural yeast sediment and particles can remain in the bottle. The cloudiness is completely harmless and many see it as a quality sign — it means the wine has not been unnecessarily manipulated.",
        },
        {
          question: "What is the difference between white natural wine and orange wine?",
          answer:
            "Both are made from white grapes, but orange wine ferments with the skins — sometimes for months — which gives amber colour, tannins and a completely different flavour profile. White natural wine is generally pressed without long skin contact and keeps a lighter, fresher style.",
        },
        {
          question: "How should you serve white natural wine?",
          answer:
            "Serve at 10–12°C — not ice-cold, or you lose the texture and complexity. Fuller white natural wines with skin contact can be served a little warmer, around 12°C, and suit substantial food such as oily fish, chicken and soft cheeses.",
        },
      ],
    },
  },
  "rose-naturvin": {
    sv: {
      title: "Rosé naturvin: köp rosé naturvin online",
      metaDescription:
        "Köp rosé naturvin online från små producenter, på Grenache, Cinsault och Syrah. Hemleverans i Sverige när pallen stänger.",
      description:
        "Rosé naturvin görs med låg intervention: ekologiskt odlade druvor, spontanjäsning med druvornas egen jäst och lite eller inget tillsatt svavel. Här hittar du rosé naturvin från små producenter i Frankrike, många från Languedoc, på druvor som Grenache, Cinsault och Syrah. Många är ofiltrerade och kan vara lätt grumliga, det är inte ett fel. Vi levererar i hela Sverige, på delad pall eller direkt hem. Läs mer i [Vad är naturvin?](/guider/vad-ar-naturvin)",
      contentHeading: "Om rosé naturvin",
      longDescription:
        "Rosé naturvin är oftast det mest lättillgängliga uttrycket av naturvin: friskt, saftigt och gjort för att drickas kylt. Utan tillsatt svavel och utan filtrering får de bleka druvorna behålla frukt och syra, ofta med en drickbarhet som konventionell rosé saknar. Många flaskor vinifieras med kort skalkontakt eller pressas direkt, så färgen blir blekrosa till lax och tanninerna hålls låga.\n\nI Languedoc görs rosé naturvin framför allt på Grenache, Cinsault och Syrah — ibland med Mourvèdre. Stilarna spänner från lätta, törstsläckande cuvéer till mer strukturerade flaskor med mineralitet från höjdlägen och skiffer. Gemensamt är ekologisk eller biodynamisk odling, vild jäsning och få eller inga tillsatser.\n\nPå varje produktsida ser du producent, region, druvor och hur vinet är odlat. ",
      tastingProfile: [
        "Friskt, saftigt och ofta lätt kyldbart",
        "Röda bär, citrus och örter",
        "Låg eller ingen tillsatt svavel",
        "Kort skalkontakt eller direktpress",
        "Serveras kylt, runt 8–12°C",
      ],
      foodPairing:
        "Rosé naturvin är utpräglat matvänligt. Passar chark, grillad fisk, sallader, pizza och medelhavsmat — gärna till hela bordet på sommaren. Servera kylt vid 8–12°C.",
      aboutText:
        "Rosé naturvin från små producenter, med druvor som Grenache, Cinsault och Syrah.",
      faq: [
        {
          question: "Vad är rosé naturvin?",
          answer:
            "Rosé naturvin är rosévin gjort av ekologiskt eller biodynamiskt odlade druvor, jäst med vilda jästsvampar och med få eller inga tillsatser i källaren. Ingen tillsatt jäst, inget socker, ingen filtrering — på sin höjd en liten mängd svavel vid buteljering. Resultatet är ett levande vin som smakar av sin plats och årgång.",
        },
        {
          question: "Hur skiljer sig rosé naturvin från vanlig rosé?",
          answer:
            "Konventionell rosé får innehålla tillsatser som odlad jäst, socker, syra och högre halter svavel, och filtreras ofta för klarhet. Rosé naturvin görs med minimal påverkan — druvan och platsen ska komma till uttryck utan att maskeras av tillsatser eller teknik.",
        },
        {
          question: "Hur serverar man rosé naturvin?",
          answer:
            "Servera kylt vid 8–12°C. Eftersom vinerna ofta är ofiltrerade kan lite fällning förekomma — häll försiktigt. Öppna gärna en stund innan, så att doften hinner öppna sig.",
        },
        {
          question: "Vilka druvor används i rosé naturvin från Languedoc?",
          answer:
            "De vanligaste är Grenache, Cinsault och Syrah, ibland med Mourvèdre. Cinsault ger lätta, saftiga viner; Grenache ger röd frukt och värme; Syrah bidrar med struktur. Många roséer är blandningar av flera druvor.",
        },
        {
          question: "Håller rosé naturvin länge?",
          answer:
            "De flesta rosé naturviner är gjorda för att drickas unga och färska, inom ett till två år. Några mer strukturerade cuvéer kan utvecklas något längre, men friskhet är poängen.",
        },
      ],
    },
  },
  "rose-natural-wine": {
    en: {
      title: "Rosé Natural Wine Online | PACT Wines",
      metaDescription:
        "Buy rosé natural wine online. Grenache, Cinsault and Syrah — home delivery. Buy online and the wine is delivered to your door when the pallet closes.",
      description:
        "Rosé natural wine is made with low intervention: organically grown grapes, spontaneous fermentation with the grapes' own yeast and little or no added sulphur. Here you will find rosé natural wine from small producers in France, many from Languedoc, on grapes such as Grenache, Cinsault and Syrah. Many are unfiltered and can be lightly cloudy — that is not a fault. We deliver across Sweden, on a shared pallet or directly home.",
      descriptionLink: {
        label: "What is natural wine?",
        href: "/guides/what-is-natural-wine",
      },
      contentHeading: "About rosé natural wine",
      longDescription:
        "Rosé natural wine is often the most approachable expression of natural wine: fresh, juicy and made to be drunk chilled. Without added sulphur and without filtration, the pale grapes keep fruit and acidity — often with a drinkability that conventional rosé lacks. Many bottles are vinified with short skin contact or pressed directly, so the colour stays pale pink to salmon and tannins stay low.\n\nIn Languedoc, rosé natural wine is made mainly from Grenache, Cinsault and Syrah — sometimes with Mourvèdre. Styles range from light, thirst-quenching cuvées to more structured bottles with minerality from altitude and schist. What they share: organic or biodynamic farming, wild fermentation and few or no additives.\n\nEach product page shows the producer, region, grapes and how the wine is farmed. ",
      tastingProfile: [
        "Fresh, juicy and often chillable",
        "Red berries, citrus and herbs",
        "Low or no added sulphur",
        "Short skin contact or direct press",
        "Serve chilled, around 8–12°C",
      ],
      foodPairing:
        "Rosé natural wine is highly food-friendly. It suits charcuterie, grilled fish, salads, pizza and Mediterranean food — ideal for the whole table in summer. Serve chilled at 8–12°C.",
      aboutText:
        "Rosé natural wine from small producers, with grapes such as Grenache, Cinsault and Syrah.",
      faq: [
        {
          question: "What is rosé natural wine?",
          answer:
            "Rosé natural wine is rosé made from organically or biodynamically farmed grapes, fermented with wild yeasts and with few or no additives in the cellar. No added yeast, no sugar, no filtration — at most a small amount of sulphur at bottling. The result is a living wine that tastes of its place and vintage.",
        },
        {
          question: "How does rosé natural wine differ from regular rosé?",
          answer:
            "Conventional rosé can contain additives such as cultured yeast, sugar, acid and higher levels of sulphur, and is often filtered for clarity. Rosé natural wine is made with minimal intervention — the grape and place should come through without being masked by additives or technology.",
        },
        {
          question: "How should you serve rosé natural wine?",
          answer:
            "Serve chilled at 8–12°C. Because the wines are often unfiltered, a little sediment may appear — pour carefully. Open a little ahead so the aromas can open up.",
        },
        {
          question: "Which grapes are used in rosé natural wine from Languedoc?",
          answer:
            "The most common are Grenache, Cinsault and Syrah, sometimes with Mourvèdre. Cinsault gives light, juicy wines; Grenache gives red fruit and warmth; Syrah adds structure. Many rosés are blends of several grapes.",
        },
        {
          question: "Does rosé natural wine age well?",
          answer:
            "Most rosé natural wines are made to be drunk young and fresh, within one to two years. A few more structured cuvées can develop a little longer, but freshness is the point.",
        },
      ],
    },
  },
  "orange-naturvin": {
    sv: {
      h1: "Orange vin",
      title: "Orange vin: köp orange naturvin online",
      metaDescription:
        "Orange vin är vitt vin som jäst med skalen. Se vårt urval av orange naturvin från små producenter, med hemleverans i Sverige.",
      description:
        "Orange vin görs av gröna druvor som jäser tillsammans med skalen, på samma sätt som rött vin. Skalkontakten ger färgen, från gyllene till bärnstensfärgad, och en lätt strävhet av tanniner. Metoden är flera tusen år gammal och kommer från Georgien, där vinet jäser i lerkärl, qvevri. Här hittar du orange naturvin från små producenter, med leverans i hela Sverige på delad pall eller direkt hem. Vill du veta mer, läs [Vad är orange vin?](/guider/vad-ar-orange-vin)",
      descriptionLink: {
        label: "Vad är orange vin?",
        href: "/guider/vad-ar-orange-vin",
      },
      contentHeading: "Om orange naturvin",
      longDescription:
        "Orange vin — eller skalkontaktvin — är vitt vin gjort som rött. Istället för att pressa bort skalen direkt får de vita druvorna jäsa tillsammans med sina skal, ibland i dagar, ibland i månader. Det ger vinet dess karaktäristiska bärnstensfärg, tanninstruktur och en helt egen aromatisk värld av torkade aprikoser, te, nötter och kryddor.\n\nOrange vin är en av de äldsta vinstilarna som finns — den har gjorts i Georgien i tusentals år — men har fått en renässans genom naturvinsrörelsen. Stilen passar naturvinsfilosofin perfekt: skalkontakten ger naturligt skydd, vilket minskar behovet av tillsatt svavel. I Languedoc experimenterar producenter som Le Bouc à Trois Pattes med orangeviner som hör till de mest uppskattade i regionen.\n\nOrange vin är en nischstil, och vi tar bara in de flaskor vi själva blir entusiastiska över.",
      tastingProfile: [
        "Bärnstensfärgad, tanninstruktur som ett rött vin",
        "Torkade aprikoser, te, nötter, kryddor",
        "Skalkontakt ger naturligt skydd",
        "En av världens äldsta vinstilar",
        "Litet, kurerat urval",
      ],
      foodPairing:
        "Orange vin är ett av de mest matvänliga vinerna som finns — tanninerna och strukturen klarar rätter som slår ut både vitt och rött. Tänk kryddstark asiatisk mat, marockanska tagines, hårdostar och chark. Servera vid 12–14°C.",
      aboutText:
        "Ett kurerat urval orange naturviner: skalkontaktviner från producenter som gärna experimenterar.",
      faq: [
        {
          question: "Vad är orange vin?",
          answer:
            "Orange vin är vitt vin gjort som rött — de vita druvorna jäser tillsammans med sina skal, ibland i dagar, ibland i månader. Skalkontakten ger vinet dess bärnstensfärg, tanninstruktur och aromer av torkade aprikoser, te, nötter och kryddor. Läs mer i [Vad är orange vin?](/guider/vad-ar-orange-vin).",
        },
        {
          question: "Smakar orange vin som vitt eller rött vin?",
          answer:
            "Ingetdera — orange vin är en egen kategori. Det har det vita vinets fruktighet men det röda vinets struktur och tanniner. Många beskriver det som ett vin med det bästa av två världar, särskilt till mat.",
        },
        {
          question: "Är orange vin alltid naturvin?",
          answer:
            "Nej, men de hör tätt ihop. Orange vin är en metod (skalkontakt), naturvin en filosofi (inga tillsatser). De flesta orangeviner görs dock av naturvinsproducenter eftersom skalkontakten ger ett naturligt skydd som minskar behovet av tillsatt svavel.",
        },
        {
          question: "Vad passar orange vin till?",
          answer:
            "Orange vin är ett av de mest matvänliga viner som finns. Tanninerna och strukturen klarar rätter som slår ut både vitt och rött — kryddstark asiatisk mat, marockanska tagines, hårdostar och chark. Servera vid 12–14 grader.",
        },
      ],
    },
  },
  "orange-natural-wine": {
    en: {
      h1: "Orange Wine",
      title: "Orange Wine: Buy Orange Natural Wine Online",
      metaDescription:
        "Orange wine is white wine fermented with its skins. Browse our orange natural wines from small producers.",
      description:
        "Orange wine is made from white grapes fermented together with their skins, which gives colour, structure and a light grip. Here you will find our orange natural wines.",
      descriptionLink: {
        label: "What is orange wine?",
        href: "/guides/what-is-orange-wine",
      },
      contentHeading: "About orange wine",
      longDescription:
        "Orange wine — or skin-contact wine — is white wine made like red. Instead of pressing the skins away immediately, the white grapes ferment together with their skins, sometimes for days, sometimes for months. This gives the wine its characteristic amber colour, tannin structure and a whole aromatic world of its own — dried apricots, tea, nuts and spice.\n\nOrange wine is one of the oldest wine styles in existence — it has been made in Georgia for thousands of years — but has had a renaissance through the natural wine movement. The style suits the natural wine philosophy perfectly: the skin contact provides natural protection, reducing the need for added sulphur. In Languedoc, producers like Le Bouc à Trois Pattes experiment with orange wines that are among the most appreciated in the region.\n\nOrange wine is a niche style, and we only bring in the bottles we get genuinely excited about.",
      tastingProfile: [
        "Amber-coloured, tannin structure like a red",
        "Dried apricots, tea, nuts, spice",
        "Skin contact provides natural protection",
        "One of the world's oldest wine styles",
        "Small, curated selection",
      ],
      foodPairing:
        "Orange wine is one of the most food-friendly wines there is — the tannins and structure handle dishes that defeat both white and red. Think spicy Asian food, Moroccan tagines, hard cheeses and charcuterie. Serve at 12–14°C.",
      aboutText:
        "A curated selection of orange natural wines: skin-contact wines from producers who like to experiment.",
      faq: [
        {
          question: "What is orange wine?",
          answer:
            "Orange wine is white wine made like red — the white grapes ferment together with their skins, sometimes for days, sometimes for months. The skin contact gives the wine its amber colour, tannin structure and aromas of dried apricots, tea, nuts and spice. Read more in [What is orange wine?](/guides/what-is-orange-wine).",
        },
        {
          question: "Does orange wine taste like white or red wine?",
          answer:
            "Neither — orange wine is its own category. It has the fruitiness of white wine but the structure and tannins of red. Many describe it as a wine with the best of both worlds, especially with food.",
        },
        {
          question: "Is orange wine always natural wine?",
          answer:
            "No, but they are closely linked. Orange wine is a method (skin contact); natural wine is a philosophy (no additives). Most orange wines are made by natural wine producers, though, because skin contact provides natural protection that reduces the need for added sulphur.",
        },
        {
          question: "What does orange wine pair with?",
          answer:
            "Orange wine is one of the most food-friendly wines there is. The tannins and structure handle dishes that defeat both white and red — spicy Asian food, Moroccan tagines, hard cheeses and charcuterie. Serve at 12–14°C.",
        },
      ],
    },
  },
  "rod-och-orange-naturvin": {
    sv: {
      title: "Rött & orange naturvin | PACT Wines",
      metaDescription:
        "Köp rött och orange naturvin. Experimentella flaskor. Du köper online och vinet levereras hem till dig när pallen stänger.",
      contentHeading: "Om rött & orange naturvin",
      longDescription:
        "Rött & orange naturvin är flaskor där producenten arbetar med både röda druvor och orangevinifiering — antingen som fältblandningar, parallella skördar i samma cuvée, eller viner som rör sig mellan lätt skalkontakt och klassisk röd jäsning. Kategorin fångar den experimentella sidan av naturvin: samma vingård, samma filosofi, men flera uttryck i ett sortiment.\n\nI praktiken hittar du här allt från lättdruckna röda med en hint av skalkontakt till mer amberfärgade viner med tydlig tannin. Gemensamt är naturvinsmetoden — vild jäsning, inga tillsatser, ekologisk eller biodynamisk odling — och den sydfranska druvbasen: Grenache, Carignan, Syrah och lokala vita druvor som får kort eller lång skalkontakt.\n\nPå PACT är urvalet litet och kuraterat. Vi listar bara viner från producenter vi själva står bakom.",
      tastingProfile: [
        "Spektrum från saftigt rött till amber och skalkontakt",
        "Tydlig frukt, levande syra, låg eller ingen tillsatt svavel",
        "Ofta drickbart ungt — ibland med lätt grumlighet",
        "Sydfranska druvor: Grenache, Carignan, Syrah m.fl.",
        "Naturvin med få eller inga tillsatser från små producenter",
      ],
      foodPairing:
        "Den här typen av vin är mångsidig vid bordet. De rödare exemplaren passar chark, grillat och medelhavsinspirerade rätter; de mer orangea klarar kryddstark mat, ugnsrostade grönsaker och hårdost. Servera svalare än ett tungt rött — ofta 12–16°C beroende på stil.",
      aboutText:
        "Ett kurerat urval rött & orange naturvin, skickas hem till dig i Sverige när pallen är full.",
    },
  },
  "red-and-orange-natural-wine": {
    en: {
      title: "Red & Orange Natural Wine | PACT Wines",
      metaDescription:
        "Buy red and orange natural wine. Experimental bottles. Buy online and the wine is delivered to your door when the pallet closes.",
      contentHeading: "About red & orange natural wine",
      longDescription:
        "Red & orange natural wine covers bottles where the producer works with both red grapes and orange winemaking — field blends, parallel harvests in the same cuvée, or wines that move between light skin contact and classic red fermentation. The category captures Languedoc's experimental side: the same vineyard, the same philosophy, but several expressions in one range.\n\nIn practice you'll find everything from easy-drinking reds with a hint of skin contact to more amber wines with clear tannin. What they share is the natural wine method — wild fermentation, no additives, organic or biodynamic farming — and the southern French grape base: Grenache, Carignan, Syrah and local white grapes given short or long skin contact.\n\nAt PACT the selection is small and curated. We list only wines from producers we stand behind.",
      tastingProfile: [
        "Spectrum from juicy red to amber and skin contact",
        "Clear fruit, lively acidity, low or no added sulphur",
        "Often drinkable young — sometimes lightly cloudy",
        "Southern French grapes: Grenache, Carignan, Syrah and more",
        "Natural wine with few or no additives from small producers",
      ],
      foodPairing:
        "This type of wine is versatile at the table. The redder examples suit charcuterie, grilled dishes and Mediterranean food; the more orange ones handle spice, roasted vegetables and hard cheese. Serve cooler than a heavy red — often 12–16°C depending on style.",
      aboutText:
        "A curated selection of red & orange natural wine, shipped to your door in Sweden when the pallet is full.",
    },
  },
  "rod-och-vit-vin": {
    sv: {
      contentHeading: "Om rött & vitt vin",
      longDescription:
        "Rött & vitt vin — ibland kallat field blend eller co-fermentation — är viner där röda och vita druvor skördas och jäser tillsammans. Det är en gammal medelhavs tradition som ger flaskor med färg och struktur någonstans mellan rosé och lätt rött: mer kropp än ett vitt, mer frukt och fräschör än många tunga röda.\n\nI Languedoc blandas ofta Grenache, Carignan eller Cinsault med vita druvor som Grenache Blanc eller Macabeu. Resultatet kan variera från nästan roséfärgade viner till djupare granat — alltid med den sydfranska solmognade frukten och den levande syran som kännetecknar regionen. Många av producenterna på PACT arbetar dessutom ekologiskt eller biodynamiskt, och flera gör vin med få eller inga tillsatser.\n\nHär hittar du flaskor för dig som vill ha något annorlunda vid bordet utan att gå fullt orange eller tungt rött — perfekt till vardagsmat och sammankomster där ett vin ska passa flera rätter.",
      tastingProfile: [
        "Fältblandningar av röda och vita druvor",
        "Färg från ljus granat till nästan rosé",
        "Fruktig, drickbar och matvänlig",
        "Typiska druvor: Grenache, Carignan, Grenache Blanc",
        "Ofta från ekologiska småproducenter i Languedoc",
      ],
      foodPairing:
        "Ett av de mest flexibla vinerna till middag. Passar grillat, pizza, kyckling, fisk i ugn och medelhavssallader. Fungerar även till lättare chark. Servera lätt kyld, runt 12–14°C, för maximal fräschör.",
      aboutText:
        "Rött & vitt vin: field blends från små producenter, med leverans i hela Sverige.",
    },
  },
  "red-and-white-wine": {
    en: {
      contentHeading: "About red & white wine",
      longDescription:
        "Red & white wine — sometimes called a field blend or co-fermentation — is wine where red and white grapes are harvested and fermented together. It is an old Mediterranean tradition that gives bottles with colour and structure somewhere between rosé and light red: more body than a white, more fruit and freshness than many heavy reds.\n\nIn Languedoc, Grenache, Carignan or Cinsault are often blended with white grapes like Grenache Blanc or Macabeu. The result can range from almost rosé-coloured wines to deeper garnet — always with the sun-ripened southern French fruit and lively acidity that define the region. Many producers on PACT also farm organically or biodynamically, and several make wine with few or no additives.\n\nHere you'll find bottles for anyone who wants something different at the table without going fully orange or heavy red — perfect for everyday food and gatherings where one wine needs to suit several dishes.",
      tastingProfile: [
        "Field blends of red and white grapes",
        "Colour from light garnet to almost rosé",
        "Fruity, drinkable and food-friendly",
        "Typical grapes: Grenache, Carignan, Grenache Blanc",
        "Often from organic small producers in Languedoc",
      ],
      foodPairing:
        "One of the most flexible wines for dinner. Suits grilled food, pizza, chicken, baked fish and Mediterranean salads. Works with lighter charcuterie too. Serve lightly chilled, around 12–14°C, for maximum freshness.",
      aboutText:
        "Red & white wine: field blends from small producers, with delivery across Sweden.",
    },
  },
  "rott-biodynamiskt-vin": {
    sv: {
      title: "Rött biodynamiskt vin | PACT Wines",
      metaDescription:
        "Köp rött biodynamiskt vin online. Röda viner från producenter som arbetar biodynamiskt. Hemleverans i Sverige via PACT.",
      contentHeading: "Om rött biodynamiskt vin",
      longDescription:
        "Biodynamiskt vin går ett steg längre än ekologiskt: vingården sköts enligt biodynamiska principer med fokus på jordhälsa, biodiversitet och en helhetssyn på vingården som levande system. Rött biodynamiskt vin från Languedoc kombinerar den filosofin med regionens naturliga styrkor — gamla Carignan-stockar, Grenache på stenig mark och Syrah med pepprig precision.\n\nI glaset möter du ofta ren frukt, tydlig mineralitet och en känsla av plats som kommer från låga skördar och manuellt arbete. Att producenten arbetar biodynamiskt är inte garanti för smak, men signalerar att odlingen investerats djupt i vingården — något som syns särskilt i torra, solutsatta lägen i södra Frankrike.\n\nAlla röda biodynamiska viner i sortimentet kommer från producenter som arbetar biodynamiskt. ",
      tastingProfile: [
        "Biodynamisk odling enligt producenten",
        "Rena, platsdrivna röda viner",
        "Carignan, Grenache, Syrah från Languedoc",
        "Mineralitet och struktur utan tung ek",
        "Från producenter som arbetar biodynamiskt",
      ],
      foodPairing:
        "Passar till det som rött vin från Medelhavet gör bäst: lamm, grytor, grillat, svamp och mogna ostar. Lättare stilar fungerar även till chark och pizza. Servera något svalare om vinet känns saftigt och ungt.",
      aboutText:
        "Rött biodynamiskt vin från producenter som arbetar biodynamiskt, med leverans i hela Sverige.",
    },
  },
  "red-biodynamic-wine": {
    en: {
      title: "Red Biodynamic Wine | PACT Wines",
      metaDescription:
        "Buy red biodynamic wine online. Red wines from producers who farm biodynamically — home delivery in Sweden via PACT.",
      contentHeading: "About red biodynamic wine",
      longDescription:
        "Biodynamic wine goes a step beyond organic: the vineyard is managed on biodynamic principles with a focus on soil health, biodiversity and seeing the vineyard as a living system. Red biodynamic wine from Languedoc combines that philosophy with the region's natural strengths — old Carignan vines, Grenache on stony ground and Syrah with peppery precision.\n\nIn the glass you often meet clean fruit, clear minerality and a sense of place that comes from low yields and manual work. That the producer farms biodynamically is no guarantee of taste, but signals deep investment in the vineyard — especially visible in dry, sun-exposed sites in southern France.\n\nAll red biodynamic wines in the range come from producers who farm biodynamically. ",
      tastingProfile: [
        "Biodynamic farming according to the producer",
        "Clean, place-driven red wines",
        "Carignan, Grenache, Syrah from Languedoc",
        "Minerality and structure without heavy oak",
        "From producers who farm biodynamically",
      ],
      foodPairing:
        "Suits what Mediterranean red does best: lamb, stews, grilled food, mushrooms and aged cheeses. Lighter styles also work with charcuterie and pizza. Serve slightly cooler if the wine feels juicy and young.",
      aboutText:
        "Red biodynamic wine from producers who farm biodynamically, with delivery across Sweden.",
    },
  },
  "vitt-biodynamiskt-vin": {
    sv: {
      title: "Vitt biodynamiskt vin | PACT Wines",
      metaDescription:
        "Köp vitt biodynamiskt vin online. Vita viner från producenter som arbetar biodynamiskt. Hemleverans i Sverige via PACT.",
      contentHeading: "Om vitt biodynamiskt vin",
      longDescription:
        "Vitt biodynamiskt vin kombinerar biodynamisk vingårdsfilosofi — jordhälsa, biodiversitet och odling enligt biodynamiska principer — med Languedocs naturliga fördelar för vita druvor: lång växtsäsong, kustnärhet och svalare höjdlägen som ger fräschör och arom.\n\nI glaset hittar du allt från rena, citrusdrivna viner på Vermentino och Grenache Blanc till mer texturala flaskor med kort skalkontakt eller oxidativ hantering. Biodynamisk odling handlar om helheten i vingården; i källaren arbetar producenterna ofta med låg intervention, vilket ger vita viner med tydlig platskaraktär snarare än standardiserad stil.\n\nDu köper flaskor online, och vinet skickas hem till dig när pallen stänger.",
      tastingProfile: [
        "Producenten arbetar biodynamiskt",
        "Frisk syra och medelhavsfrukt",
        "Vermentino, Grenache Blanc, Roussanne m.fl.",
        "Från kust- och höjdlägesvingårdar",
        "Leverans i hela Sverige",
      ],
      foodPairing:
        "Skaldjur, grillad fisk, sallader, getost och lättare kycklingrätter. Viner med mer textur passar även till grönsaksrätter i ugn. Servera kallt, runt 10–12°C.",
      aboutText:
        "Vitt biodynamiskt vin från producenter som arbetar biodynamiskt, med leverans i hela Sverige.",
    },
  },
  "white-biodynamic-wine": {
    en: {
      title: "White Biodynamic Wine | PACT Wines",
      metaDescription:
        "Buy white biodynamic wine online. White wines from producers who farm biodynamically — home delivery in Sweden via PACT.",
      contentHeading: "About white biodynamic wine",
      longDescription:
        "White biodynamic wine combines biodynamic vineyard philosophy — soil health, biodiversity and farming according to biodynamic principles — with Languedoc's natural strengths for white grapes: long growing season, coastal influence and cooler altitude sites that give freshness and aroma.\n\nIn the glass you'll find everything from clean, citrus-driven wines on Vermentino and Grenache Blanc to more textured bottles with short skin contact or oxidative handling. Biodynamic farming is about the whole vineyard; in the cellar producers often work with low intervention, giving whites with clear sense of place rather than a standardised style.",
      tastingProfile: [
        "The producer farms biodynamically",
        "Fresh acidity and Mediterranean fruit",
        "Vermentino, Grenache Blanc, Roussanne and more",
        "From coastal and altitude vineyards",
        "Delivery across Sweden",
      ],
      foodPairing:
        "Shellfish, grilled fish, salads, goat's cheese and lighter chicken dishes. More textured wines also suit baked vegetable dishes. Serve chilled, around 10–12°C.",
      aboutText:
        "White biodynamic wine from producers who farm biodynamically, with delivery across Sweden.",
    },
  },
  "orange-biodynamiskt-vin": {
    sv: {
      title: "Orange biodynamiskt vin | PACT Wines",
      metaDescription:
        "Köp orange biodynamiskt vin online. Skalkontaktviner från producenter som arbetar biodynamiskt. Hemleverans i Sverige via PACT.",
      contentHeading: "Om orange biodynamiskt vin",
      longDescription:
        "Orange biodynamiskt vin förenar två idéer som passar varandra: skalkontakt på vita druvor som ger färg, tannin och textur — och biodynamisk odling som stärker vingårdens ekosystem och ger sunda, koncentrerade druvor att arbeta med.\n\nI Languedoc görs orangevin ofta på Grenache Blanc, Macabeu och andra lokala sorter med dagar eller veckor på skalet. Att producenten arbetar biodynamiskt signalerar djup investering i vingården; resultatet kan variera från lätt, te-liknande viner till mer strukturerade flaskor med kryddig garrigue och fast tannin.\n\nUrval på PACT är litet och kuraterat. Du köper flaskor online, och vinet skickas hem till dig när pallen stänger.",
      tastingProfile: [
        "Biodynamisk odling enligt producenten",
        "Vita druvor med skalkontakt",
        "Amberfärg, textur och medelhavsörter",
        "Grenache Blanc, Macabeu och lokala sorter",
        "Producenten arbetar biodynamiskt",
      ],
      foodPairing:
        "Kryddstark mat, moroccan-inspirerade rätter, grillad fisk, svamp och hårdost. Servera lätt kyld, runt 12–14°C.",
      aboutText:
        "Orange biodynamiskt vin: skalkontakt och biodynamisk odling enligt producenten.",
    },
  },
  "orange-biodynamic-wine": {
    en: {
      title: "Orange Biodynamic Wine | PACT Wines",
      metaDescription:
        "Buy orange biodynamic wine online. Skin-contact wines from producers who farm biodynamically — home delivery in Sweden via PACT.",
      contentHeading: "About orange biodynamic wine",
      longDescription:
        "Orange biodynamic wine brings together two ideas that suit each other: skin contact on white grapes for colour, tannin and texture — and biodynamic farming that strengthens the vineyard ecosystem and gives sound, concentrated grapes to work with.\n\nIn Languedoc, orange wines are often made from Grenache Blanc, Macabeu and other local varieties with days or weeks on the skins. That the producer farms biodynamically signals deep investment in the vineyard; results can range from light, tea-like wines to more structured bottles with spicy garrigue and firm tannin.\n\nPACT's selection is small and curated. You buy bottles online, and the wine ships to your door when the pallet closes.",
      tastingProfile: [
        "Biodynamic farming according to the producer",
        "White grapes with skin contact",
        "Amber colour, texture and Mediterranean herbs",
        "Grenache Blanc, Macabeu and local varieties",
        "The producer farms biodynamically",
      ],
      foodPairing:
        "Spiced food, Moroccan-inspired dishes, grilled fish, mushrooms and hard cheese. Serve lightly chilled, around 12–14°C.",
      aboutText:
        "Orange biodynamic wine: skin contact and biodynamic farming according to the producer.",
    },
  },
  "rod-och-vit-biodynamiskt-vin": {
    sv: {
      contentHeading: "Om rött & vitt biodynamiskt vin",
      longDescription:
        "Rött & vitt biodynamiskt vin — field blends eller co-fermentation — är flaskor där röda och vita druvor skördas och jäser tillsammans, från vingårdar som sköts enligt biodynamiska principer. Det ger viner med färg och struktur någonstans mellan rosé och lätt rött, ofta med mer frukt och fräschör än tunga röda.\n\nI Languedoc blandas ofta Grenache, Carignan eller Cinsault med vita druvor som Grenache Blanc eller Macabeu. Biodynamisk odling gäller vingården enligt producentens arbetssätt; stilen i glaset kan variera från nästan roséfärgat till djupare granat. Gemensamt är låga skördar, manuellt arbete och producenter som ser vingården som ett levande system.\n\nPACTs urval är litet. Vinet skickas hem till dig i Sverige när pallen är full.",
      tastingProfile: [
        "Biodynamisk odling enligt producenten",
        "Co-fermentation av röda och vita druvor",
        "Drickbar, fruktig och matvänlig",
        "Grenache, Carignan, Grenache Blanc m.fl.",
        "Från små producenter",
      ],
      foodPairing:
        "Ett vin för hela bordet — chark, fisk, kyckling, pizza och grönsaker. Servera lätt kyld för bästa balans.",
      aboutText:
        "Rött & vitt biodynamiskt vin: field blends från producenter som arbetar biodynamiskt.",
    },
  },
  "red-and-white-biodynamic-wine": {
    en: {
      contentHeading: "About red & white biodynamic wine",
      longDescription:
        "Red & white biodynamic wine — field blends or co-fermentation — is wine where red and white grapes are harvested and fermented together, from vineyards managed on biodynamic principles. That gives bottles with colour and structure somewhere between rosé and light red, often with more fruit and freshness than heavy reds.\n\nIn Languedoc, Grenache, Carignan or Cinsault are often blended with white grapes like Grenache Blanc or Macabeu. Biodynamic farming applies to the vineyard according to the producer's practice; styles in the glass can range from almost rosé-coloured to deeper garnet. What they share is low yields, manual work and producers who see the vineyard as a living system.\n\nPACT's selection is small. The wine is shipped to your door in Sweden when the pallet is full.",
      tastingProfile: [
        "Biodynamic farming according to the producer",
        "Co-fermentation of red and white grapes",
        "Drinkable, fruity and food-friendly",
        "Grenache, Carignan, Grenache Blanc and more",
        "From small producers",
      ],
      foodPairing:
        "A wine for the whole table — charcuterie, fish, chicken, pizza and vegetables. Serve lightly chilled for the best balance.",
      aboutText:
        "Red & white biodynamic wine: field blends from producers who farm biodynamically.",
    },
  },
  "rod-och-orange-biodynamiskt-vin": {
    sv: {
      contentHeading: "Om rött & orange biodynamiskt vin",
      longDescription:
        "Rött & orange biodynamiskt vin samlar flaskor där producenten arbetar biodynamiskt i vingården och uttrycker sig genom både röda druvor och orangevinifiering — fältblandningar, parallella skördar i samma cuvée, eller viner som rör sig mellan lätt skalkontakt och klassisk röd jäsning.\n\nKategorin fångar den experimentella sidan av biodynamiskt vin: samma vingård, samma filosofi, men flera uttryck i sortimentet. Du kan hitta allt från lättdruckna röda med en hint av skalkontakt till amberfärgade viner med tydlig tannin. Druvbasen är sydfransk — Grenache, Carignan, Syrah och lokala vita sorter.",
      tastingProfile: [
        "Biodynamisk odling enligt producenten",
        "Spektrum mellan rött och orange",
        "Fältblandningar och skalkontakt",
        "Grenache, Carignan, Syrah och lokala vita druvor",
        "Leverans i hela Sverige",
      ],
      foodPairing:
        "Medelhavsmat, grillade grönsaker, chark och kryddiga rätter. Servera svalt — testa 12–15°C.",
      aboutText:
        "Rött & orange biodynamiskt vin från producenter som arbetar biodynamiskt.",
    },
  },
  "red-and-orange-biodynamic-wine": {
    en: {
      contentHeading: "About red & orange biodynamic wine",
      longDescription:
        "Red & orange biodynamic wine brings together bottles where the producer farms biodynamically and expresses both red grapes and orange winemaking — field blends, parallel harvests in the same cuvée, or wines that move between light skin contact and classic red fermentation.\n\nThe category captures Languedoc's experimental side: the same vineyard, the same biodynamic philosophy, but several expressions in the range. You can find everything from easy-drinking reds with a hint of skin contact to amber wines with clear tannin. The grape base is southern French — Grenache, Carignan, Syrah and local white varieties.\n\nBuy before the pallet closes.",
      tastingProfile: [
        "Biodynamic farming according to the producer",
        "Spectrum between red and orange",
        "Field blends and skin contact",
        "Grenache, Carignan, Syrah and local white grapes",
        "Delivery across Sweden",
      ],
      foodPairing:
        "Mediterranean food, grilled vegetables, charcuterie and spiced dishes. Serve slightly chilled — try 12–15°C.",
      aboutText:
        "Red & orange biodynamic wine from producers who farm biodynamically.",
    },
  },
  "vitt-ekologiskt-vin": {
    sv: {
      title: "Vitt ekologiskt vin | PACT Wines",
      metaDescription:
        "Köp vitt ekologiskt vin online. Certifierat ekologiska vita viner. Hemleverans i Sverige via PACT.",
      contentHeading: "Om vitt ekologiskt vin",
      longDescription:
        "Ekologiskt vin innebär att druvorna odlas utan syntetiska bekämpningsmedel, konstgödsel och med respekt för jord och ekosystem — certifierat enligt EU:s ekologiska regler. Vitt ekologiskt vin från Languedoc utnyttjar regionens långa växtsäsong och kustnära eller höjdbelägna vingårdar för att ge friska, aromatiska viner med tydlig frukt.\n\nHär hittar du allt från rena, friska viner på Vermentino och Grenache Blanc till mer texturala stilar med kort skalkontakt. Många producenter arbetar också med minimal intervention i källaren, även om ekologisk certifiering i sig handlar om vingården. Det ger vita viner som är lätta att dricka men ändå har personlighet.\n\nNär tillräckligt många har köpt fylls en pall, och vinet skickas hem.",
      tastingProfile: [
        "EU-certifierad ekologisk odling",
        "Friska vita viner med tydlig frukt",
        "Vermentino, Grenache Blanc, Roussanne m.fl.",
        "Från kust- och höjdlägesvingårdar",
        "Från certifierade producenter",
      ],
      foodPairing:
        "Perfekt till fisk, skaldjur, sallader, getost och lättare kycklingrätter. Viner med mer kropp klarar även grönsaksrätter i ugn och medelhavsinspirerad mat. Servera kallt men inte iskallt — 10–12°C är ofta idealiskt.",
      aboutText:
        "Vitt ekologiskt vin från certifierade producenter, med leverans i hela Sverige.",
    },
  },
  "white-organic-wine": {
    en: {
      title: "White Organic Wine | PACT Wines",
      metaDescription:
        "Buy white organic wine online. Certified organic white wines — home delivery in Sweden via PACT.",
      contentHeading: "About white organic wine",
      longDescription:
        "Organic wine means grapes grown without synthetic pesticides or fertilisers, with respect for soil and ecosystem — certified under EU organic rules. White organic wine from Languedoc uses the region's long growing season and coastal or altitude vineyards to produce fresh, aromatic wines with clear fruit.\n\nHere you'll find everything from clean, crisp wines on Vermentino and Grenache Blanc to more textured styles with short skin contact. Many producers also work with minimal intervention in the cellar, even though organic certification itself concerns the vineyard. That gives white wines that are easy to drink but still have personality.\n\nWhen enough people have reserved, a pallet fills and the wine is shipped to your door in Sweden.",
      tastingProfile: [
        "EU-certified organic farming",
        "Fresh white wines with clear fruit",
        "Vermentino, Grenache Blanc, Roussanne and more",
        "From coastal and altitude vineyards",
        "From certified producers",
      ],
      foodPairing:
        "Perfect with fish, shellfish, salads, goat's cheese and lighter chicken dishes. Wines with more body also handle baked vegetables and Mediterranean food. Serve cold but not ice-cold — 10–12°C is often ideal.",
      aboutText:
        "White organic wine from certified producers, with delivery across Sweden.",
    },
  },
  "orange-ekologiskt-vin": {
    sv: {
      title: "Orange ekologiskt vin | PACT Wines",
      metaDescription:
        "Köp orange ekologiskt vin. Certifierat ekologiska skalkontaktviner. Hemleverans i Sverige via PACT.",
      contentHeading: "Om orange ekologiskt vin",
      longDescription:
        "Orange ekologiskt vin förenar skalkontakt på vita druvor med ekologisk odling enligt EU:s regler — utan syntetiska bekämpningsmedel i vingården och med fokus på jordhälsa och biodiversitet. Skalkontakten ger färg, tannin och textur som ett rött vin skulle ha, men med vit druvas frukt och syra.\n\nI Languedoc görs orangevin ofta på Grenache Blanc, Macabeu och andra lokala sorter. Ekologisk certifiering gäller vingården; i källaren arbetar många producenter med minimal intervention, vilket ger flaskor med tydlig platskaraktär. Stilarna spänner från lätt och te-liknande till mer strukturerade viner med kryddig garrigue.\n\nDu köper flaskor online, och vinet skickas hem till dig när pallen stänger.",
      tastingProfile: [
        "EU-certifierad ekologisk odling",
        "Vita druvor med skalkontakt",
        "Amberfärg, textur och medelhavsörter",
        "Grenache Blanc, Macabeu och lokala sorter",
        "Leverans i hela Sverige",
      ],
      foodPairing:
        "Kryddstark mat, grillad fisk, svamp, hårdost och medelhavsinspirerade rätter. Servera lätt kyld, runt 12–14°C.",
      aboutText:
        "Orange ekologiskt vin från certifierad odling.",
    },
  },
  "orange-organic-wine": {
    en: {
      title: "Orange Organic Wine | PACT Wines",
      metaDescription:
        "Buy orange organic wine. Certified organic skin-contact wines — home delivery in Sweden via PACT.",
      contentHeading: "About orange organic wine",
      longDescription:
        "Orange organic wine combines skin contact on white grapes with organic farming under EU rules — no synthetic pesticides in the vineyard and a focus on soil health and biodiversity. Skin contact gives colour, tannin and texture like a red wine would, but with a white grape's fruit and acidity.\n\nIn Languedoc, orange wines are often made from Grenache Blanc, Macabeu and other local varieties. Organic certification applies to the vineyard; in the cellar many producers work with minimal intervention, giving bottles with clear sense of place. Styles range from light and tea-like to more structured wines with spicy garrigue.",
      tastingProfile: [
        "EU-certified organic farming",
        "White grapes with skin contact",
        "Amber colour, texture and Mediterranean herbs",
        "Grenache Blanc, Macabeu and local varieties",
        "Delivery across Sweden",
      ],
      foodPairing:
        "Spiced food, grilled fish, mushrooms, hard cheese and Mediterranean-inspired dishes. Serve lightly chilled, around 12–14°C.",
      aboutText:
        "Orange organic wine from certified farming.",
    },
  },
  "rod-och-orange-ekologiskt-vin": {
    sv: {
      contentHeading: "Om rött & orange ekologiskt vin",
      longDescription:
        "Den här kategorin samlar ekologiskt odlade viner som rör sig mellan rött och orange — antingen genom fältblandningar, kort skalkontakt på vita druvor kombinerat med röda, eller producenters experimentella cuvéer. Det är en nisch, men en viktig en: den visar hur Languedocs producenter uttrycker samma ekologiska vingård på flera sätt.\n\nEkologisk certifiering säkerställer att druvorna odlats utan syntetiska medel i vingården. I källaren varierar stilen — vissa flaskor är lättdruckna och rödfruktiga, andra har tydlig amberfärg och tannin från skalkontakt. Gemensamt är den sydfranska druvbasen och den direkta, fruktiga profilen.\n\nUrval på PACT är litet och speglar vad våra producenter faktiskt gör just nu. ",
      tastingProfile: [
        "EU-certifierad ekologisk odling",
        "Spektrum mellan rött och orange",
        "Fältblandningar och skalkontakt vanligt",
        "Grenache, Carignan och lokala vita druvor",
        "Från små producenter",
      ],
      foodPairing:
        "Fungerar till medelhavsmat, grillade grönsaker, chark och rätter med kryddor som kräver både frukt och struktur. Servera svalt — testa 12–15°C och justera efter hur orange vinet känns.",
      aboutText:
        "Rött & orange ekologiskt vin i ett kurerat urval, med leverans i hela Sverige.",
    },
  },
  "red-and-orange-organic-wine": {
    en: {
      contentHeading: "About red & orange organic wine",
      longDescription:
        "This category gathers organically farmed wines that move between red and orange — through field blends, short skin contact on white grapes combined with reds, or producers' experimental cuvées. It is a niche, but an important one: it shows how producers express the same organic vineyard in several ways.\n\nOrganic certification ensures grapes were grown without synthetic inputs in the vineyard. In the cellar styles vary — some bottles are easy-drinking and red-fruited, others have clear amber colour and tannin from skin contact. What they share is the southern French grape base and a direct, fruity profile.\n\nThe selection at PACT is small and reflects what our producers are actually making right now. ",
      tastingProfile: [
        "EU-certified organic farming",
        "Spectrum between red and orange",
        "Field blends and skin contact common",
        "Grenache, Carignan and local white grapes",
        "From small producers",
      ],
      foodPairing:
        "Works with Mediterranean food, grilled vegetables, charcuterie and dishes with spice that need both fruit and structure. Serve cool — try 12–15°C and adjust depending on how orange the wine feels.",
      aboutText:
        "Red & orange organic wine in a curated selection, with delivery across Sweden.",
    },
  },
  "rott-ekologiskt-vin": {
    sv: {
      title: "Rött ekologiskt vin | PACT Wines",
      metaDescription:
        "Köp rött ekologiskt vin online. Carignan, Grenache och Syrah. EU-certifierat, hemleverans i Sverige via PACT.",
      contentHeading: "Om rött ekologiskt vin",
      longDescription:
        "Rött ekologiskt vin från Languedoc bygger på sydfransk druvtradition — Carignan, Grenache, Syrah, Cinsault — odlad enligt EU:s ekologiska regler. Utan syntetiska bekämpningsmedel och med fokus på jordhälsa får vingårdarna uttrycka plats tydligare, vilket ofta syns i renare frukt och mer transparent smak.\n\nStilarna spänner från lätta, nästan svalserverade röda till mer strukturerade viner från gamla stockar. Ekologisk certifiering handlar om vingården; i källaren kan producenterna fortfarande arbeta med minimal intervention eller mer klassiska metoder. På PACT väljer vi producenter vars ekologiska röda viner vi tycker är genuint bra — inte bara korrekt certifierade.",
      tastingProfile: [
        "EU-certifierad ekologisk odling",
        "Carignan, Grenache, Syrah från Languedoc",
        "Från lättdrucket till strukturerat",
        "Tydlig frukt och medelhavskaraktär",
        "Från certifierade producenter",
      ],
      foodPairing:
        "Klassiska röda kombinationer: lamm, gryta, grillat, svamp och ost. Lättare viner till chark och pizza. Servera något svalare för unga, fruktiga stilar.",
      aboutText:
        "Rött ekologiskt vin från certifierade producenter, med leverans i hela Sverige.",
    },
  },
  "red-organic-wine": {
    en: {
      title: "Red Organic Wine | PACT Wines",
      metaDescription:
        "Buy red organic wine online. Carignan, Grenache and Syrah — EU-certified, home delivery in Sweden via PACT.",
      contentHeading: "About red organic wine",
      longDescription:
        "Red organic wine from Languedoc builds on southern French grape tradition — Carignan, Grenache, Syrah, Cinsault — grown under EU organic rules. Without synthetic pesticides and with a focus on soil health, vineyards express place more clearly, which often shows in cleaner fruit and more transparent flavour.\n\nStyles range from light, almost chillable reds to more structured wines from old vines. Organic certification concerns the vineyard; in the cellar producers may still work with minimal intervention or more classic methods. At PACT we choose producers whose organic reds we think are genuinely good — not just correctly certified.",
      tastingProfile: [
        "EU-certified organic farming",
        "Carignan, Grenache, Syrah from Languedoc",
        "From easy-drinking to structured",
        "Clear fruit and Mediterranean character",
        "From certified producers",
      ],
      foodPairing:
        "Classic red pairings: lamb, stew, grilled food, mushrooms and cheese. Lighter wines with charcuterie and pizza. Serve slightly cooler for young, fruity styles.",
      aboutText:
        "Red organic wine from certified producers, with delivery across Sweden.",
    },
  },
  "rod-och-vit-naturvin": {
    sv: {
      contentHeading: "Om rött & vitt naturvin",
      longDescription:
        "Naturvin gjort på både röda och vita druvor — co-fermentation eller fältblandning — kombinerar två av naturvinsrörelsens mest tillgängliga idéer: ärligt jordnära vinifiering med få eller inga tillsatser, och den drickbara, matvänliga stil som uppstår när rött och vitt möts i samma tank.\n\nI Languedoc är detta inget gimmick utan en levande tradition bland unga producenter som vill fånga hela vingårdens skörd i en flaska. Du kan få allt från nästan roséfärgade naturviner till djupare, saftiga röda med en friskhet som kommer från de vita druvorna. Vild jäsning, ingen filtrering och låg eller ingen svavel är norm.\n\nPACTs urval är litet. Vi tar bara in flaskor från producenter vi litar på.",
      tastingProfile: [
        "Co-fermentation av röda och vita druvor",
        "Naturvin: vild jäsning, inga tillsatser",
        "Drickbar, fruktig och matvänlig",
        "Låg eller ingen tillsatt svavel",
        "Från små producenter",
      ],
      foodPairing:
        "Ett naturvin för hela bordet — chark, fisk, kyckling, pizza och grönsaker. Servera lätt kyld för bästa balans mellan frukt och syra.",
      aboutText:
        "Rött & vitt naturvin: field blends från små producenter.",
    },
  },
  "red-and-white-natural-wine": {
    en: {
      contentHeading: "About red & white natural wine",
      longDescription:
        "Natural wine made from both red and white grapes — co-fermentation or field blend — combines two of the natural wine movement's most accessible ideas: honest, earthy winemaking with few or no additives, and the drinkable, food-friendly style that emerges when red and white meet in the same tank.\n\nIn Languedoc this is not a gimmick but a living tradition among young producers who want to capture the whole vineyard harvest in one bottle. You can get everything from almost rosé-coloured natural wines to deeper, juicier reds with freshness from the white grapes. Wild fermentation, no filtration and low or no sulphur is the norm.\n\nPACT's selection is small. We only bring in bottles from producers we trust.",
      tastingProfile: [
        "Co-fermentation of red and white grapes",
        "Natural wine: wild fermentation, no additives",
        "Drinkable, fruity and food-friendly",
        "Low or no added sulphur",
        "From small producers",
      ],
      foodPairing:
        "A natural wine for the whole table — charcuterie, fish, chicken, pizza and vegetables. Serve lightly chilled for the best balance of fruit and acidity.",
      aboutText:
        "Red & white natural wine: field blends from small producers.",
    },
  },
};

export function getWineCategoryContentOverride(
  slug: string,
  locale: AppLocale,
): WineCategoryContentOverride | undefined {
  const override = WINE_CATEGORY_CONTENT_OVERRIDES[slug]?.[locale];
  if (!override) return undefined;

  const hasContent =
    Boolean(override.h1?.trim()) ||
    Boolean(override.description?.trim()) ||
    Boolean(override.descriptionLink) ||
    Boolean(override.longDescription?.trim()) ||
    Boolean(override.tastingProfile?.length) ||
    Boolean(override.foodPairing?.trim()) ||
    Boolean(override.aboutText?.trim()) ||
    Boolean(override.contentHeading?.trim()) ||
    Boolean(override.title?.trim()) ||
    Boolean(override.metaDescription?.trim()) ||
    Boolean(override.faq?.length);

  return hasContent ? override : undefined;
}

export function mergeWineCategoryContent(
  category: WineCategory,
): WineCategory {
  const override = getWineCategoryContentOverride(
    category.slug,
    category.locale,
  );
  if (!override) return category;

  return {
    ...category,
    ...(override.h1 !== undefined ? { h1: override.h1 } : {}),
    ...(override.description !== undefined
      ? { description: override.description }
      : {}),
    ...(override.descriptionLink !== undefined
      ? { descriptionLink: override.descriptionLink }
      : {}),
    ...(override.longDescription !== undefined
      ? { longDescription: override.longDescription }
      : {}),
    ...(override.tastingProfile !== undefined
      ? { tastingProfile: override.tastingProfile }
      : {}),
    ...(override.foodPairing !== undefined
      ? { foodPairing: override.foodPairing }
      : {}),
    ...(override.aboutText !== undefined
      ? { aboutText: override.aboutText }
      : {}),
    ...(override.contentHeading !== undefined
      ? { contentHeading: override.contentHeading }
      : {}),
    ...(override.title !== undefined ? { title: override.title } : {}),
    ...(override.metaDescription !== undefined
      ? { metaDescription: override.metaDescription }
      : {}),
    ...(override.faq !== undefined ? { faq: override.faq } : {}),
  };
}
