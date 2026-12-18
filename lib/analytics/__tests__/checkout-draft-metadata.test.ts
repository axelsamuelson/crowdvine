import { describe, expect, it } from "vitest";
import {
  deliveryLinesForAnalytics,
  formatCheckoutDraftSummary,
  missingCheckoutFields,
  postalDraftAnalytics,
} from "../checkout-draft-metadata";

describe("postalDraftAnalytics", () => {
  it("returns null for empty input", () => {
    expect(postalDraftAnalytics("")).toBeNull();
    expect(postalDraftAnalytics("   ")).toBeNull();
  });

  it("stores postal_prefix (first 3) and flags incomplete postcodes", () => {
    expect(postalDraftAnalytics("11")).toEqual({
      digits: 2,
      complete: false,
    });
    expect(postalDraftAnalytics("114")).toEqual({
      postal_prefix: "114",
      digits: 3,
      complete: false,
    });
    expect(postalDraftAnalytics("114 28")).toEqual({
      postal_prefix: "114",
      digits: 5,
      complete: true,
    });
  });
});

describe("deliveryLinesForAnalytics", () => {
  it("never returns raw PII values", () => {
    const flags = deliveryLinesForAnalytics({
      fullName: "Anna Andersson",
      email: "anna@example.com",
      phone: "0701234567",
      street: "Storgatan 1",
      city: "Stockholm",
      postal: "11428",
      countryCode: "SE",
      regionCode: null,
    });
    expect(flags).toEqual({
      has_full_name: true,
      has_email: true,
      has_phone: true,
      has_street: true,
      has_city: true,
      has_postal: true,
      country_code: "SE",
      region_code: null,
    });
    expect(JSON.stringify(flags)).not.toMatch(/Anna|example\.com|070|Storgatan/);
  });
});

describe("formatCheckoutDraftSummary", () => {
  it("labels an incomplete postal on checkout_abandoned", () => {
    expect(
      formatCheckoutDraftSummary({
        postal_prefix: "114",
        postal_complete: false,
        digits: 3,
      }),
    ).toBe("postnr 114 (3 siffror, ofullständigt)");
  });

  it("labels checkout_postal_started keystrokes", () => {
    expect(
      formatCheckoutDraftSummary({
        postal_prefix: "114",
        digits: 3,
        complete: false,
      }),
    ).toBe("postnr 114 (3 siffror, ofullständigt)");
  });

  it("summarizes field flags and truncates legacy postal_digits to 3", () => {
    expect(
      formatCheckoutDraftSummary({
        has_full_name: true,
        has_street: true,
        has_postal: true,
        has_city: true,
        postal_digits: "11428",
        postal_complete: true,
        abandon_reason: "incomplete_fields",
        field: "email",
        code: "fields_incomplete",
      }),
    ).toContain("incomplete_fields");
    expect(
      formatCheckoutDraftSummary({
        has_full_name: true,
        has_street: true,
        has_postal: true,
        has_city: true,
        postal_digits: "11428",
        postal_complete: true,
      }),
    ).toMatch(/postnr 114\b/);
    expect(
      formatCheckoutDraftSummary({
        postal_digits: "11428",
        postal_complete: true,
      }),
    ).not.toContain("11428");
  });
});

describe("missingCheckoutFields", () => {
  it("lists missing delivery fields", () => {
    expect(
      missingCheckoutFields(
        "delivery",
        deliveryLinesForAnalytics({
          fullName: null,
          email: "a@b.c",
          phone: null,
          street: "",
          city: "Stockholm",
          postal: "11428",
          countryCode: "SE",
          regionCode: null,
        }),
      ),
    ).toEqual(["street", "full_name"]);
  });
});
