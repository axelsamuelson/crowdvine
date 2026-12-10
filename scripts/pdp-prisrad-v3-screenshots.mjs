/**
 * v3 screenshots: expanded price breakdown on up-tempo-2024 SV+EN @ 390/1440.
 * Writes to /opt/cursor/artifacts/pdp-prisrad/v3/ — do not commit.
 */
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
import { join } from "node:path";

const OUT = "/opt/cursor/artifacts/pdp-prisrad/v3";
const BASE = process.env.PDP_BASE_URL || "http://localhost:3000";

const shots = [
  { name: "up-tempo-sv", path: "/produkt/up-tempo-2024", locale: "sv-SE" },
  { name: "up-tempo-en", path: "/product/up-tempo-2024", locale: "en-US" },
];

const viewports = [
  { name: "390", width: 390, height: 1000 },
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
      locale: shot.locale,
    });
    const page = await context.newPage();
    await page.goto(`${BASE}${shot.path}`, {
      waitUntil: "networkidle",
      timeout: 90000,
    });
    const cookieBtn = page.locator(
      'button:has-text("Acceptera"), button:has-text("Godkänn"), button:has-text("Accept")',
    );
    if (await cookieBtn.first().isVisible().catch(() => false)) {
      await cookieBtn.first().click().catch(() => {});
    }

    const control = page.getByRole("button", {
      name: /Vad priset innehåller|What's in the price|prisinformation|price info/i,
    });
    await control.first().click();
    await page.waitForSelector('[data-testid="pdp-price-breakdown"]', {
      timeout: 10000,
    });
    await page.waitForTimeout(400);

    const breakdown = page.getByTestId("pdp-price-breakdown");
    await breakdown.scrollIntoViewIfNeeded().catch(() => {});

    const file = join(OUT, `${shot.name}-${vp.name}.png`);
    await page.screenshot({ path: file, fullPage: false });
    const text = (await breakdown.innerText().catch(() => "")).replace(
      /\s+/g,
      " ",
    );
    results.push({ file, text: text.slice(0, 400) });
    await context.close();
  }
}

await browser.close();
console.log(JSON.stringify(results, null, 2));
