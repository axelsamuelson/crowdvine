import { describe, expect, it } from "vitest";
import { analyticsPathFromUrl } from "@/lib/analytics/path-from-url";

describe("analyticsPathFromUrl (landing_path contract)", () => {
  it("keeps homepage as '/' for absolute and relative roots", () => {
    expect(analyticsPathFromUrl("https://pactwines.com/")).toBe("/");
    expect(analyticsPathFromUrl("https://pactwines.com")).toBe("/");
    expect(analyticsPathFromUrl("/")).toBe("/");
  });

  it("keeps '/' when homepage has UTM / query (no query in path)", () => {
    expect(analyticsPathFromUrl("https://pactwines.com/?utm_source=test")).toBe(
      "/",
    );
    expect(analyticsPathFromUrl("/?utm_source=test")).toBe("/");
    expect(
      analyticsPathFromUrl("https://pactwines.com/?utm_source=x&email=a@b.se"),
    ).toBe("/");
  });

  it("normalizes shop landings without query string", () => {
    expect(
      analyticsPathFromUrl("https://pactwines.com/vin/naturvin-lada?foo=bar"),
    ).toBe("/vin/naturvin-lada");
    expect(analyticsPathFromUrl("/vin/naturvin-lada?foo=bar")).toBe(
      "/vin/naturvin-lada",
    );
    expect(analyticsPathFromUrl("/vin/naturvin-lada/")).toBe(
      "/vin/naturvin-lada",
    );
  });

  it("returns null for missing/invalid empty input", () => {
    expect(analyticsPathFromUrl(null)).toBeNull();
    expect(analyticsPathFromUrl(undefined)).toBeNull();
    expect(analyticsPathFromUrl("")).toBeNull();
    expect(analyticsPathFromUrl("   ")).toBeNull();
  });

  it("strips hash and does not embed tokens/emails in the path", () => {
    expect(
      analyticsPathFromUrl(
        "https://pactwines.com/checkout#access_token=sekret",
      ),
    ).toBe("/checkout");
    expect(
      analyticsPathFromUrl("/reservation-status?email=leak@example.com"),
    ).toBe("/reservation-status");
  });
});
