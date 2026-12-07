/**
 * Fixture matching prod schema for Dirty Wine pallet assortment tests.
 * Columns mirror migrations 074/075/076/159/218 (and lib/b2b-pallet-stock.ts reads).
 */

export type FixtureShipment = {
  id: string;
  name: string;
  status: "inactive" | "in_transit" | "active";
  is_active: boolean;
  shipped_at: string | null;
  delivered_at: string | null;
};

export type FixtureShipmentItem = {
  shipment_id: string;
  wine_id: string;
  quantity: number;
  quantity_sold: number;
};

/** Catalog includes 7 DW-assortment wines + 2 outside (must be hidden on Dirty Wine). */
export const FIXTURE_WINES = [
  { id: "wine-in-1", handle: "in-stock-one", title: "In Stock One" },
  { id: "wine-in-2", handle: "in-stock-two", title: "In Stock Two" },
  { id: "wine-in-3", handle: "in-stock-three", title: "In Stock Three" },
  { id: "wine-in-4", handle: "in-stock-four", title: "In Stock Four" },
  { id: "wine-out-1", handle: "sold-out-one", title: "Sold Out One" },
  { id: "wine-out-2", handle: "sold-out-two", title: "Sold Out Two" },
  { id: "wine-incoming-1", handle: "coming-soon-one", title: "Coming Soon One" },
  { id: "wine-hidden-1", handle: "outside-one", title: "Outside Assortment One" },
  { id: "wine-hidden-2", handle: "outside-two", title: "Outside Assortment Two" },
] as const;

export const ACTIVE_SHIPMENT_ID = "ship-active-1";
export const TRANSIT_SHIPMENT_ID = "ship-transit-1";

export const FIXTURE_SHIPMENTS: FixtureShipment[] = [
  {
    id: ACTIVE_SHIPMENT_ID,
    name: "TEST fixture active",
    status: "active",
    is_active: true,
    shipped_at: "2026-01-01T00:00:00.000Z",
    delivered_at: "2026-01-08T00:00:00.000Z",
  },
  {
    id: TRANSIT_SHIPMENT_ID,
    name: "TEST fixture in_transit",
    status: "in_transit",
    is_active: false,
    shipped_at: "2026-02-01T00:00:00.000Z",
    delivered_at: null,
  },
];

/** Active: 4 in stock + 2 sold out. Transit: 1 coming soon. */
export const FIXTURE_ITEMS: FixtureShipmentItem[] = [
  { shipment_id: ACTIVE_SHIPMENT_ID, wine_id: "wine-in-1", quantity: 12, quantity_sold: 0 },
  { shipment_id: ACTIVE_SHIPMENT_ID, wine_id: "wine-in-2", quantity: 12, quantity_sold: 2 },
  { shipment_id: ACTIVE_SHIPMENT_ID, wine_id: "wine-in-3", quantity: 24, quantity_sold: 0 },
  { shipment_id: ACTIVE_SHIPMENT_ID, wine_id: "wine-in-4", quantity: 6, quantity_sold: 1 },
  { shipment_id: ACTIVE_SHIPMENT_ID, wine_id: "wine-out-1", quantity: 12, quantity_sold: 12 },
  { shipment_id: ACTIVE_SHIPMENT_ID, wine_id: "wine-out-2", quantity: 8, quantity_sold: 8 },
  { shipment_id: TRANSIT_SHIPMENT_ID, wine_id: "wine-incoming-1", quantity: 24, quantity_sold: 0 },
];

export const EXPECTED_DW_STATUS: Record<
  string,
  "in_stock" | "out_of_stock" | "incoming"
> = {
  "wine-in-1": "in_stock",
  "wine-in-2": "in_stock",
  "wine-in-3": "in_stock",
  "wine-in-4": "in_stock",
  "wine-out-1": "out_of_stock",
  "wine-out-2": "out_of_stock",
  "wine-incoming-1": "incoming",
};

export const DW_ASSORTMENT_IDS = Object.keys(EXPECTED_DW_STATUS);

export function shipmentById(id: string): FixtureShipment {
  const s = FIXTURE_SHIPMENTS.find((row) => row.id === id);
  if (!s) throw new Error(`missing shipment ${id}`);
  return s;
}

/** Rows as returned by PostgREST embeds used in B2B_PALLET_ITEM_STOCK_SELECT. */
export function stockSelectRowsForActivePallets() {
  return FIXTURE_ITEMS.filter((item) => {
    const shipment = shipmentById(item.shipment_id);
    return shipment.is_active === true;
  }).map((item) => {
    const shipment = shipmentById(item.shipment_id);
    return {
      wine_id: item.wine_id,
      quantity: item.quantity,
      quantity_sold: item.quantity_sold,
      shipment_id: item.shipment_id,
      b2b_pallet_shipments: {
        cost_cents: 50_000,
        is_active: shipment.is_active,
      },
    };
  });
}

/** Rows as returned by presence query (status in_transit|active). */
export function presenceSelectRows() {
  return FIXTURE_ITEMS.filter((item) => {
    const status = shipmentById(item.shipment_id).status;
    return status === "active" || status === "in_transit";
  }).map((item) => ({
    wine_id: item.wine_id,
    b2b_pallet_shipments: {
      status: shipmentById(item.shipment_id).status,
    },
  }));
}
