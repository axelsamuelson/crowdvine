import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { translate } from "@/lib/i18n/messages";

const root = process.cwd();

function read(rel: string) {
  return readFileSync(resolve(root, rel), "utf8");
}

describe("§9b PDP gallery i18n", () => {
  it("exposes SV/EN gallery aria labels (no hardcoded UI strings required)", () => {
    expect(translate("sv", "product.pdp.galleryPrevious")).toBe("Föregående bild");
    expect(translate("en", "product.pdp.galleryPrevious")).toBe("Previous image");
    expect(translate("sv", "product.pdp.galleryNext")).toBe("Nästa bild");
    expect(translate("en", "product.pdp.galleryNext")).toBe("Next image");
    expect(
      translate("sv", "product.pdp.galleryLabel", { current: 1, total: 2 }),
    ).toBe("Produktbilder, bild 1 av 2");
    expect(
      translate("en", "product.pdp.galleryLabel", { current: 2, total: 2 }),
    ).toBe("Product images, image 2 of 2");
  });
});

describe("§9b desktop gallery plate + controls", () => {
  const gallery = read("app/product/[handle]/components/desktop-gallery.tsx");
  const wrapper = read(
    "app/product/[handle]/components/desktop-gallery-wrapper.tsx",
  );

  it("uses sticky full-height plate under header with #faf5ee (PACT)", () => {
    expect(wrapper).toMatch(/sticky top-\[var\(--top-spacing\)\]/);
    expect(wrapper).toMatch(
      /h-\[calc\(100vh-var\(--top-spacing\)\)\]/,
    );
    expect(wrapper).toMatch(
      /max-h-\[calc\(100vh-var\(--top-spacing\)\)\]/,
    );
    expect(wrapper).toMatch(/bg-\[#faf5ee\]/);
    expect(wrapper).toMatch(/rounded-none/);
    expect(wrapper).toMatch(/2xl:col-span-8 2xl:col-start-5/);
    expect(wrapper).toMatch(/col-span-7 col-start-6/);
    expect(wrapper).toMatch(/self-stretch/);
    // Cream padding under header — not muted gray md:pt-6 on the image
    expect(wrapper).toMatch(/pt-\[var\(--top-spacing\)\]/);
    expect(wrapper).not.toMatch(/md:pt-6/);
    expect(wrapper).not.toMatch(/-mt-\[var\(--top-spacing\)\]/);
  });

  it("uses Alternativ A unified bottom-right capsule [‹ | 1 / 2 | ›]", () => {
    expect(gallery).toMatch(/product\.pdp\.galleryPrevious/);
    expect(gallery).toMatch(/product\.pdp\.galleryNext/);
    expect(gallery).toMatch(/pdp-gallery-controls/);
    expect(gallery).toMatch(/pdp-gallery-prev/);
    expect(gallery).toMatch(/pdp-gallery-next/);
    expect(gallery).toMatch(/pdp-gallery-counter/);
    expect(gallery).toMatch(/bottom-5 right-5/);
    expect(gallery).toMatch(/bg-popover/);
    expect(gallery).toMatch(/border-border/);
    expect(gallery).toMatch(/rounded-md/);
    expect(gallery).toMatch(/divide-x divide-border/);
    expect(gallery).toMatch(/h-11 w-11/);
    expect(gallery).toMatch(/min-h-\[44px\]/);
    expect(gallery).toMatch(/text-xs font-medium tabular-nums/);
    // Spaced counter format: index + 1} / {total
    expect(gallery).toMatch(/\{index \+ 1\} \/ \{total\}/);
    expect(gallery).not.toMatch(/opacity-50/);
    expect(gallery).not.toMatch(/left-3 top-1\/2/);
    expect(gallery).not.toMatch(/rounded-full/);
    expect(gallery).toMatch(
      /focus-visible:ring-2 focus-visible:ring-foreground focus-visible:ring-offset-2/,
    );
    expect(gallery).toMatch(/ArrowLeft/);
    expect(gallery).toMatch(/ArrowRight/);
    expect(gallery).toMatch(/multi \? \(/);
    expect(gallery).toMatch(/object-contain object-center/);
    expect(gallery).not.toMatch(/object-cover/);
    expect(gallery).not.toMatch(/object-top/);
    expect(gallery).not.toMatch(/pt-4 md:pt-6/);
  });
});

describe("§9b mobile gallery", () => {
  const mobile = read(
    "app/product/[handle]/components/mobile-gallery-slider.tsx",
  );

  it("is square max 60vh, flush under header, object-contain center on cream", () => {
    expect(mobile).toMatch(/aspect-square/);
    expect(mobile).toMatch(/max-h-\[60vh\]/);
    expect(mobile).toMatch(/bg-\[#faf5ee\]/);
    expect(mobile).toMatch(/pt-\[var\(--top-spacing\)\]/);
    expect(mobile).not.toMatch(/pt-\[calc\(var\(--top-spacing\)\+0\.75rem\)\]/);
    expect(mobile).toMatch(/object-contain object-center/);
    expect(mobile).not.toMatch(/object-cover/);
    expect(mobile).not.toMatch(/object-top/);
    expect(mobile).toMatch(/totalImages > 1/);
  });

  it("uses Alternativ A bottom-right counter with platform tokens (no opacity-50)", () => {
    expect(mobile).toMatch(/pdp-gallery-counter/);
    expect(mobile).toMatch(/bottom-3 right-3/);
    expect(mobile).toMatch(/bg-popover/);
    expect(mobile).toMatch(/border-border/);
    expect(mobile).toMatch(/rounded-md/);
    expect(mobile).toMatch(/text-foreground/);
    expect(mobile).toMatch(/text-\[11px\] font-medium tracking-\[0\.04em\] tabular-nums/);
    expect(mobile).toMatch(/\{selectedIndex \+ 1\} \/ \{totalImages\}/);
    expect(mobile).not.toMatch(/opacity-50/);
    expect(mobile).not.toMatch(/outline-secondary/);
    expect(mobile).not.toMatch(/rounded-full/);
    expect(mobile).not.toMatch(/from \"@\/components\/ui\/badge\"/);
  });
});

describe("§9b PDP layout wiring", () => {
  const layout = read("components/product/product-pdp-layout.tsx");

  it("unsticks left buy column; map under fact boxes; gallery column image-only", () => {
    // Left column is no longer sticky / h-screen
    expect(layout).not.toMatch(
      /sticky top-0 col-span-5[\s\S]*md:h-screen/,
    );
    expect(layout).toMatch(/pdp-producer-map-slot/);
    expect(layout).toMatch(/WineProducerMap/);
    // Map not under desktop gallery
    expect(layout).toMatch(
      /DesktopGalleryWrapper>\s*<Suspense[\s\S]*?<\/Suspense>\s*<\/DesktopGalleryWrapper>/,
    );
    // No separate mobile-only map block outside the grid
    expect(layout).not.toMatch(/md:hidden">\{producerMap\}/);
    // Mobile gallery slot without fixed 60vh/min-h shell gap
    expect(layout).not.toMatch(/h-\[60vh\] min-h-\[400px\]/);
    expect(layout).toMatch(/max-md:pt-5/);
    expect(layout).toMatch(/pdp-buy-column-slot/);
  });

  it("does not touch ProducerBand / recommendations / PLP wiring", () => {
    expect(layout).toMatch(/ProducerBand/);
    expect(layout).toMatch(/PdpRecommendationsSection|belowFold/);
    expect(layout).toMatch(/PdpBuyColumn/);
  });
});
