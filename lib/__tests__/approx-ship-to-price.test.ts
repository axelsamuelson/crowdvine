import { describe, expect, it } from "vitest";

import {
  formatSekBeside,
  formatShipToLocalPrice,
} from "@/lib/market/approx-ship-to-price";

describe("formatShipToLocalPrice", () => {
  it("uses the ship-to currency as the main price", () => {
    expect(formatShipToLocalPrice(280, "FR")).toBe("ca 25 EUR");
    expect(formatShipToLocalPrice(105, "US")).toBe("ca 10 USD");
  });

  it("stays hidden for Sweden and for a missing country", () => {
    expect(formatShipToLocalPrice(280, "SE")).toBeNull();
    expect(formatShipToLocalPrice(280, null)).toBeNull();
  });

  it("keeps the kronor amount beside the local price", () => {
    expect(formatSekBeside(280)).toBe("280 kr");
    expect(formatSekBeside(1044)).toBe("1\u00a0044 kr");
  });
});
