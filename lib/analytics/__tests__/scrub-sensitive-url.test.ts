import { describe, expect, it } from "vitest";
import { scrubSensitiveUrlParams } from "@/lib/analytics/scrub-sensitive-url";

describe("scrubSensitiveUrlParams", () => {
  it("keeps utm_* and strips email from page_url", () => {
    expect(
      scrubSensitiveUrlParams(
        "https://pactwines.com/signup?email=a@b.se&utm_source=x",
      ),
    ).toBe("https://pactwines.com/signup?utm_source=x");
  });

  it("strips auth token params from auth-code-error URLs", () => {
    expect(
      scrubSensitiveUrlParams(
        "https://pactwines.com/auth/auth-code-error?email=a@b.se&token_hash=th&otp=123456&utm_campaign=c",
      ),
    ).toBe("https://pactwines.com/auth/auth-code-error?utm_campaign=c");
  });

  it("strips code / access_token / refresh_token", () => {
    expect(
      scrubSensitiveUrlParams(
        "https://pactwines.com/auth/callback?code=pkce&access_token=at&refresh_token=rt",
      ),
    ).toBe("https://pactwines.com/auth/callback");
  });

  it("returns URLs without query unchanged", () => {
    expect(scrubSensitiveUrlParams("https://pactwines.com/vin")).toBe(
      "https://pactwines.com/vin",
    );
  });

  it("returns null for empty input", () => {
    expect(scrubSensitiveUrlParams(null)).toBeNull();
    expect(scrubSensitiveUrlParams("")).toBeNull();
    expect(scrubSensitiveUrlParams("   ")).toBeNull();
  });
});
