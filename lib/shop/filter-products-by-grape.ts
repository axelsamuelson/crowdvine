import { grapeLabelMatches } from "@/lib/grape-match";
import type { Product } from "@/lib/shopify/types";

export function filterProductsByGrapes(
  products: Product[],
  grapes: string[],
): Product[] {
  if (!grapes || grapes.length === 0) return products;

  const wanted = grapes.map((g) => g.trim()).filter(Boolean);
  if (wanted.length === 0) return products;

  return products.filter((product) => {
    const opt = product.options?.find((o) =>
      String(o?.name || "").toLowerCase().includes("grape"),
    );
    if (opt?.values?.length) {
      return opt.values.some((v) => {
        const name = typeof v === "string" ? v : v?.name;
        if (!name) return false;
        return wanted.some((grape) => grapeLabelMatches(String(name), grape));
      });
    }

    if (product.variants?.length) {
      return product.variants.some((variant) => {
        return (variant?.selectedOptions || []).some((so) => {
          const n = String(so?.name || "").toLowerCase();
          if (!n.includes("grape")) return false;
          const value = String(so?.value || "");
          return wanted.some((grape) => grapeLabelMatches(value, grape));
        });
      });
    }

    if (product.tags?.length) {
      return product.tags.some((t) =>
        wanted.some((grape) => grapeLabelMatches(String(t || ""), grape)),
      );
    }

    return false;
  });
}
