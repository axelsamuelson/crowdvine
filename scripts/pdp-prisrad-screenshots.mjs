/**
 * Light-mode PDP prisrad screenshots (390 + 1440) for Camille/Inès review.
 * Writes to /opt/cursor/artifacts/pdp-prisrad/ — do not commit.
 */
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
import { join } from "node:path";

const OUT = "/opt/cursor/artifacts/pdp-prisrad";
const BASE = process.env.PDP_BASE_URL || "http://localhost:3000";

const shots = [
  {
    name: "producer-up-tempo",
    path: "/produkt/up-tempo-2024",
    expandBreakdown: false,
    followSource: false,
  },
  {
    name: "wholesaler-a-love-supreme",
    path: "/produkt/a-love-supreme-2024",
    expandBreakdown: false,
    followSource: false,
  },
  {
    name: "fallback-preview",
    path: "/dev/pdp-prisrad-preview",
    expandBreakdown: false,
    followSource: false,
  },
  {
    name: "producer-price-expanded",
    path: "/produkt/up-tempo-2024",
    expandBreakdown: true,
    followSource: false,
  },
  {
    name: "wholesaler-source-target",
    path: "/produkt/a-love-supreme-2024",
    expandBreakdown: false,
    followSource: true,
  },
];

const viewports = [
  { name: "390", width: 390, height: 900 },
  { name: "1440", width: 1440, height: 1100 },
];

mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ headless: true });
const results = [];

for (const vp of viewports) {
  for (const shot of shots) {
    const context = await browser.newContext({
      viewport: { width: vp.width, height: vp.height },
      colorScheme: "light",
      locale: "sv-SE",
    });
    const page = await context.newPage();
    const url = `${BASE}${shot.path}`;
    await page.goto(url, { waitUntil: "networkidle", timeout: 90000 });
    // Dismiss cookie banner if present
    const cookieBtn = page.locator(
      'button:has-text("Acceptera"), button:has-text("Godkänn"), button:has-text("Accept")',
    );
    if (await cookieBtn.first().isVisible().catch(() => false)) {
      await cookieBtn.first().click().catch(() => {});
    }

    if (shot.expandBreakdown) {
      const control = page.getByRole("button", {
        name: /Vad priset innehåller|Show price|prisinformation/i,
      });
      await control.first().click();
      await page.waitForTimeout(400);
    }

    let boxText = null;
    const boxLine = page.getByTestId("pdp-box-price-line");
    if (await boxLine.count()) {
      boxText = (await boxLine.first().innerText()).trim();
    }

    if (shot.followSource) {
      const link = page.locator('[data-testid="pdp-six-pack-linked"] a').first();
      if (await link.count()) {
        await Promise.all([
          page.waitForNavigation({ waitUntil: "networkidle", timeout: 60000 }),
          link.click(),
        ]);
      }
    }

    // Focus buy column: scroll price into view when present
    const priceLine = page.locator("text=Inkl. moms").first();
    if (await priceLine.count()) {
      await priceLine.scrollIntoViewIfNeeded().catch(() => {});
    }

    const file = join(OUT, `${shot.name}-${vp.name}.png`);
    await page.screenshot({ path: file, fullPage: false });
    results.push({
      file,
      viewport: vp.name,
      shot: shot.name,
      url: page.url(),
      boxText,
    });
    await context.close();
  }
}

await browser.close();
console.log(JSON.stringify(results, null, 2));
