import { describe, expect, it } from "vitest";

import {
  formatSekBeside,
  formatShipToLocalPrice,
} from "@/lib/market/approx-ship-to-price";

describe("formatShipToLocalPrice", () => {
  it("uses the ship-to currency as the main price without a SEK parenthesis", () => {
    expect(formatShipToLocalPrice(280, "FR")).toBe("ca 25 EUR");
    expect(formatShipToLocalPrice(105, "US")).toBe("ca 10 USD");
    expect(formatShipToLocalPrice(216, "NO")).toBe("ca 223 NOK");
    expect(formatShipToLocalPrice(105, "US")).not.toMatch(/\(/);
    expect(formatShipToLocalPrice(216, "NO")).not.toMatch(/kr/);
  });

  it("stays hidden for Sweden so the SEK child (… kr) is shown unchanged", () => {
    expect(formatShipToLocalPrice(280, "SE")).toBeNull();
    expect(formatShipToLocalPrice(216, "SE")).toBeNull();
    expect(formatShipToLocalPrice(280, null)).toBeNull();
  });

  it("formats kronor labels used when Ship to is Sweden", () => {
    expect(formatSekBeside(280)).toBe("280 kr");
    expect(formatSekBeside(1044)).toBe("1\u00a0044 kr");
    expect(formatSekBeside(216)).toBe("216 kr");
  });

  it("groups thousands like SEK for NOK, USD and kronor above 1000", () => {
    // 1078 SEK → ca 1 111 NOK (sv-SE grouping / NBSP)
    expect(formatShipToLocalPrice(1078, "NO")).toBe("ca 1\u00a0111 NOK");
    // 10_500 SEK → ca 1 000 USD
    expect(formatShipToLocalPrice(10_500, "US")).toBe("ca 1\u00a0000 USD");
    expect(formatSekBeside(1078)).toBe("1\u00a0078 kr");
    expect(formatShipToLocalPrice(1078, "NO")).toMatch(/1[\u00a0 ]111/);
    expect(formatShipToLocalPrice(10_500, "US")).toMatch(/1[\u00a0 ]000/);
  });
});
