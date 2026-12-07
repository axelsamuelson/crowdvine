/**
 * Dirty Wine assortment: hide wines that are not on active/in-transit pallets
 * (`b2bAvailability === "hidden"`). PACT keeps the full catalog.
 */
export function filterB2BAssortment<
  T extends { b2bAvailability?: string | null },
>(products: readonly T[], isB2BSite: boolean): T[] {
  if (!isB2BSite) return products.slice();
  return products.filter((product) => product.b2bAvailability !== "hidden");
}
