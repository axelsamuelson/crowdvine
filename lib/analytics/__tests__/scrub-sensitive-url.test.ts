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

  it("strips code / access_token / refresh_token from query", () => {
    expect(
      scrubSensitiveUrlParams(
        "https://pactwines.com/auth/callback?code=pkce&access_token=at&refresh_token=rt",
      ),
    ).toBe("https://pactwines.com/auth/callback");
  });

  it("drops hash fragments that contain sensitive token keys", () => {
    expect(
      scrubSensitiveUrlParams(
        "https://pactwines.com/auth/callback#access_token=at&refresh_token=rt&type=bearer",
      ),
    ).toBe("https://pactwines.com/auth/callback");
    expect(
      scrubSensitiveUrlParams(
        "https://pactwines.com/app#access_token=secret&utm_source=x",
      ),
    ).toBe("https://pactwines.com/app");
  });

  it("scrubs relative URLs", () => {
    expect(
      scrubSensitiveUrlParams("/signup?email=a@b.se&utm_source=x"),
    ).toBe("/signup?utm_source=x");
    expect(
      scrubSensitiveUrlParams("/auth/callback#access_token=at&refresh_token=rt"),
    ).toBe("/auth/callback");
  });

  it("strips email-looking values under unknown param names", () => {
    expect(
      scrubSensitiveUrlParams(
        "https://pactwines.com/x?e=a@b.se&mail=c@d.se&user_email=e@f.se&utm_source=x",
      ),
    ).toBe("https://pactwines.com/x?utm_source=x");
    const nested = scrubSensitiveUrlParams(
      "https://pactwines.com/x?next=%2Fsignup%3Femail%3Da%40b.se&utm_medium=email",
    );
    expect(nested).toBeTruthy();
    const u = new URL(nested!);
    expect(u.searchParams.get("utm_medium")).toBe("email");
    expect(u.searchParams.get("next")).toBe("/signup");
    expect(nested).not.toMatch(/email=|a@b|%40/i);
  });

  it("never throws on malformed URI / bad percent-encoding", () => {
    expect(() =>
      scrubSensitiveUrlParams("https://pactwines.com/x?q=%E0%A4%A&email=a@b.se"),
    ).not.toThrow();
    const scrubbed = scrubSensitiveUrlParams(
      "https://pactwines.com/x?q=%E0%A4%A&email=a@b.se&utm_source=x",
    );
    expect(scrubbed).toBeTruthy();
    expect(scrubbed).not.toMatch(/email=|a@b/i);
  });

  it("returns URLs without query/hash unchanged", () => {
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
