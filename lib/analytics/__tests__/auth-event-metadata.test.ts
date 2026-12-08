import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  buildAuthEmailLinkSentMetadata,
  buildAuthEmailStepAbandonedMetadata,
  emailDomainFromAddress,
  metadataContainsAtSign,
} from "@/lib/analytics/auth-event-metadata";

describe("auth-event-metadata (no email PII)", () => {
  it("extracts domain without @", () => {
    expect(emailDomainFromAddress("Ada@Example.COM")).toBe("example.com");
    expect(emailDomainFromAddress("nodomain")).toBeNull();
  });

  it("link_sent metadata never contains @ or full email", () => {
    const meta = buildAuthEmailLinkSentMetadata({
      source: "checkout",
      email: "shopper@example.com",
    });
    expect(meta).toEqual({
      source: "checkout",
      email_domain: "example.com",
    });
    expect(meta).not.toHaveProperty("email");
    expect(metadataContainsAtSign(meta)).toBe(false);
  });

  it("abandoned metadata never contains @ or full email", () => {
    const meta = buildAuthEmailStepAbandonedMetadata({
      lastField: "email",
      email: "shopper@example.com",
    });
    expect(meta).toEqual({
      last_field: "email",
      email_domain: "example.com",
    });
    expect(meta).not.toHaveProperty("email");
    expect(metadataContainsAtSign(meta)).toBe(false);
  });

  it("checkout-email-auth uses privacy-safe builders; login/access omit email metadata", () => {
    const authSrc = readFileSync(
      join(process.cwd(), "components/checkout/checkout-email-auth.tsx"),
      "utf8",
    );
    expect(authSrc).toMatch(/buildAuthEmailLinkSentMetadata/);
    expect(authSrc).toMatch(/buildAuthEmailStepAbandonedMetadata/);
    // Must not put raw email into trackEvent metadata object literals.
    expect(authSrc).not.toMatch(
      /metadata:\s*\{[^}]*\bemail:\s*(trimmed|entered)/,
    );

    const loginSrc = readFileSync(
      join(process.cwd(), "app/log-in/page.tsx"),
      "utf8",
    );
    expect(loginSrc).not.toMatch(
      /eventType:\s*"user_first_login"[\s\S]{0,120}metadata:\s*\{\s*email\s*\}/,
    );

    const accessSrc = readFileSync(
      join(process.cwd(), "components/form-access-request.tsx"),
      "utf8",
    );
    expect(accessSrc).not.toMatch(
      /eventType:\s*"access_request_submitted"[\s\S]{0,120}metadata:\s*\{\s*email\s*\}/,
    );
    expect(accessSrc).not.toMatch(
      /eventType:\s*"access_approved"[\s\S]{0,160}\bemail:\s*values\.email/,
    );
  });
});
