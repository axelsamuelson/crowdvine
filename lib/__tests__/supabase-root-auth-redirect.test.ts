import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import {
  AUTH_FLOW_COOKIE,
  AUTH_NEXT_COOKIE,
} from "@/lib/auth/auth-flow-cookies";
import {
  queryNextForAuthForward,
  supabaseRootAuthRedirect,
} from "@/lib/auth/supabase-root-auth-redirect";

describe("supabaseRootAuthRedirect", () => {
  it("forwards query next when present", () => {
    const req = new NextRequest(
      "https://example.com/?code=11111111-1111-4111-8111-111111111111&next=/checkout",
    );
    const res = supabaseRootAuthRedirect(req);
    expect(res).not.toBeNull();
    const loc = res!.headers.get("location") ?? "";
    expect(loc).toContain("/auth/callback");
    expect(loc).toContain("next=%2Fcheckout");
  });

  it("without query next: does not forward next=/checkout from cookie or invent default", () => {
    const req = new NextRequest(
      "https://example.com/?code=11111111-1111-4111-8111-111111111111",
      {
        headers: {
          cookie: `${AUTH_NEXT_COOKIE}=/checkout; ${AUTH_FLOW_COOKIE}=checkout`,
        },
      },
    );
    const res = supabaseRootAuthRedirect(req);
    expect(res).not.toBeNull();
    const loc = res!.headers.get("location") ?? "";
    expect(loc).toContain("/auth/callback");
    expect(loc).toContain("code=");
    expect(loc).not.toMatch(/[?&]next=/);
  });

  it("queryNextForAuthForward rejects cookie-style inventing", () => {
    expect(queryNextForAuthForward(null)).toBeNull();
    expect(queryNextForAuthForward("/checkoutfoo")).toBe("/checkoutfoo"); // forwarder only validates path shape
    expect(queryNextForAuthForward("/checkout")).toBe("/checkout");
  });
});
