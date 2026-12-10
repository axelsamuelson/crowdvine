import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PdpBoxPriceLine } from "@/components/product/pdp-box-price-line";
import { PdpCommerceInfoBlock } from "@/components/product/pdp-commerce-info-block";
import { PdpPriceLine } from "@/components/product/pdp-price-line";
import { PalletZoneStatusProvider } from "@/components/pdp/pallet-zone-status-provider";
import type { PdpSixPackSourceResult } from "@/lib/pdp/six-pack-source";
import { formatSixBottleBoxAmount, sixBottleBoxPriceSek } from "@/lib/pdp/box-price";
import type { Product } from "@/lib/shopify/types";

export const metadata: Metadata = {
  title: "PDP prisrad preview",
  robots: { index: false, follow: false },
};

function mockProduct(bottleSek: number): Product {
  const amount = String(bottleSek);
  return {
    id: "dev-pdp-prisrad",
    title: "Preview wine",
    handle: "preview-wine",
    description: "",
    descriptionHtml: "",
    featuredImage: {
      id: "img",
      url: "/default-wine.png",
      altText: "Preview",
      width: 600,
      height: 600,
    },
    currencyCode: "SEK",
    priceRange: {
      minVariantPrice: { amount, currencyCode: "SEK" },
      maxVariantPrice: { amount, currencyCode: "SEK" },
    },
    seo: { title: "Preview", description: "" },
    options: [],
    tags: [],
    variants: [],
    images: [],
    availableForSale: true,
    productType: "wine",
    priceBreakdown: {
      costAmount: 100,
      exchangeRate: 1,
      alcoholTaxCents: 2000,
      marginPercentage: 30,
      basePriceCents: bottleSek * 100,
    },
  } as Product;
}

const FALLBACK: PdpSixPackSourceResult = {
  mode: "fallback",
  sourceType: "wholesaler",
  label: null,
  href: null,
};

/**
 * Light-mode buy-column preview for fallback six-pack line screenshots.
 * Not indexed; production (non-preview) → 404.
 */
export default function PdpPrisradPreviewPage() {
  if (
    process.env.NODE_ENV === "production" &&
    process.env.VERCEL_ENV !== "preview"
  ) {
    notFound();
  }

  const bottleSek = 496;
  const product = mockProduct(bottleSek);
  const box = sixBottleBoxPriceSek(bottleSek)!;
  const boxLabel = formatSixBottleBoxAmount(box, "sv");

  return (
    <PalletZoneStatusProvider productHandle="preview-wine" initialData={null}>
      <main className="min-h-screen bg-muted p-6 text-foreground">
        <div className="mx-auto w-full max-w-md space-y-4 rounded-md bg-popover p-4">
          <p className="text-lg font-semibold tabular-nums">{bottleSek} kr</p>
          <PdpPriceLine product={product} locale="sv">
            <PdpBoxPriceLine product={product} locale="sv" />
          </PdpPriceLine>
          <p
            className="text-xs text-muted-foreground"
            data-testid="preview-box-amount"
          >
            Expected box: {boxLabel}
          </p>
          <div className="h-11 w-full rounded-md bg-black text-center text-sm leading-[2.75rem] text-white">
            Köp
          </div>
          <PdpCommerceInfoBlock
            locale="sv"
            productId={product.id}
            sixPackSource={FALLBACK}
            showDirectDelivery
          />
        </div>
      </main>
    </PalletZoneStatusProvider>
  );
}
