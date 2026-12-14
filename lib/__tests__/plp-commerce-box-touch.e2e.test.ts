/**
 * E2E: PLP card single-tap → PDP on a real touch-emulated iPhone viewport.
 * Uses playwright-core + @sparticuz/chromium (CI-safe) with hasTouch / isMobile.
 * Commerce box must stay hidden; no first-tap-reveal.
 */
import { describe, expect, it } from "vitest";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { chromium, type Browser, type Page } from "playwright-core";

const FIXTURE = pathToFileURL(
  path.resolve(__dirname, "fixtures/plp-commerce-box-touch.html"),
).href;

async function launchBrowser(): Promise<Browser> {
  const sparticuz = (await import("@sparticuz/chromium")).default;
  const executablePath = await sparticuz.executablePath();
  return chromium.launch({
    executablePath,
    headless: true,
    args: [
      ...sparticuz.args,
      "--no-sandbox",
      "--disable-setuid-sandbox",
      "--disable-dev-shm-usage",
    ],
  });
}

async function openTouchPage(): Promise<{ browser: Browser; page: Page }> {
  const browser = await launchBrowser();
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    userAgent:
      "Mozilla/5.0 (iPhone; CPU iPhone OS 15_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.0 Mobile/15E148 Safari/604.1",
  });
  const page = await context.newPage();
  const client = await context.newCDPSession(page);
  await client.send("Emulation.setEmulatedMedia", {
    features: [
      { name: "hover", value: "none" },
      { name: "pointer", value: "coarse" },
    ],
  });
  await page.goto(FIXTURE, { waitUntil: "domcontentloaded" });
  return { browser, page };
}

async function tapCard(page: Page, id: string) {
  const locator = page.locator(`[data-plp-card="${id}"]`);
  const box = await locator.boundingBox();
  if (!box) throw new Error(`no bbox ${id}`);
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height * 0.4);
  await page.waitForTimeout(250);
}

describe("PLP commerce box touch E2E (iPhone 390)", () => {
  it("single tap navigates to PDP; commerce box never reveals", async () => {
    const { browser, page } = await openTouchPage();
    try {
      const media = await page.evaluate(() => ({
        hoverNone: matchMedia("(hover: none)").matches,
        pointerCoarse: matchMedia("(pointer: coarse)").matches,
      }));
      expect(media.hoverNone).toBe(true);
      expect(media.pointerCoarse).toBe(true);

      expect(await page.evaluate(() => window.__plpFixture.isTouchUi())).toBe(
        true,
      );
      expect(await page.evaluate(() => window.__plpFixture.boxDisplay("a"))).toBe(
        "none",
      );
      expect(
        await page.evaluate(() => window.__plpFixture.isRevealed("a")),
      ).toBe(false);

      await tapCard(page, "a");
      expect(await page.evaluate(() => window.__navigated)).toBe("/produkt/a");
      expect(
        await page.evaluate(() => window.__plpFixture.isRevealed("a")),
      ).toBe(false);
      expect(await page.evaluate(() => window.__plpFixture.boxDisplay("a"))).toBe(
        "none",
      );

      await page.evaluate(() => {
        window.__navigated = null;
      });
      await tapCard(page, "b");
      expect(await page.evaluate(() => window.__navigated)).toBe("/produkt/b");
      expect(
        await page.evaluate(() => window.__plpFixture.isRevealed("b")),
      ).toBe(false);
    } finally {
      await browser.close();
    }
  }, 90_000);
});

declare global {
  interface Window {
    __plpFixture: {
      isRevealed: (id: string) => boolean;
      opacity: (id: string) => string;
      boxDisplay: (id: string) => string;
      isTouchUi: () => boolean;
    };
    __lastReserve?: string | null;
    __navigated?: string | null;
  }
}
