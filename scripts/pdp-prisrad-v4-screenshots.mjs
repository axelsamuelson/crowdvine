/**
 * v4 screenshots (Inès / Margaux review):
 * - PDP up-tempo SV+EN @ 390/1440 closed + expanded
 * - fpack PLP @ 390/1440
 * Writes to /opt/cursor/artifacts/pdp-prisrad/v4/ — do not commit.
 */
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
import { join } from "node:path";

const OUT = "/opt/cursor/artifacts/pdp-prisrad/v4";
const BASE = process.env.PDP_BASE_URL || "http://localhost:3000";

mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ headless: true });
const results = [];

async function dismissCookies(page) {
  const cookieBtn = page.locator(
    'button:has-text("Acceptera"), button:has-text("Godkänn"), button:has-text("Accept")',
  );
  if (await cookieBtn.first().isVisible().catch(() => false)) {
    await cookieBtn.first().click().catch(() => {});
  }
}

async function shot(page, name) {
  const file = join(OUT, `${name}.png`);
  await page.screenshot({ path: file, fullPage: false });
  results.push(file);
}

// Resolve live fpack href from wholesaler PDP
const probe = await browser.newPage();
await probe.goto(`${BASE}/produkt/a-love-supreme-2024`, {
  waitUntil: "networkidle",
  timeout: 90000,
});
await dismissCookies(probe);
const fpackHref =
  (await probe
    .locator('[data-testid="pdp-six-pack-linked"] a')
    .first()
    .getAttribute("href")
    .catch(() => null)) || "/vin?fpack=blandlada-languedoc";
await probe.close();

const viewports = [
  { name: "390", width: 390, height: 1000 },
  { name: "1440", width: 1440, height: 1100 },
];

const locales = [
  { name: "sv", path: "/produkt/up-tempo-2024", locale: "sv-SE" },
  { name: "en", path: "/product/up-tempo-2024", locale: "en-US" },
];

for (const vp of viewports) {
  for (const loc of locales) {
    const context = await browser.newContext({
      viewport: { width: vp.width, height: vp.height },
      colorScheme: "light",
      locale: loc.locale,
    });
    const page = await context.newPage();
    await page.goto(`${BASE}${loc.path}`, {
      waitUntil: "networkidle",
      timeout: 90000,
    });
    await dismissCookies(page);
    const price = page.locator("text=/Inkl\\. moms|Incl\\. VAT/").first();
    if (await price.count()) await price.scrollIntoViewIfNeeded().catch(() => {});
    await shot(page, `up-tempo-${loc.name}-closed-${vp.name}`);

    const control = page.getByRole("button", {
      name: /Vad priset innehåller|What's in the price/i,
    });
    await control.first().click();
    await page.waitForSelector('[data-testid="pdp-price-breakdown"]', {
      timeout: 10000,
    });
    await page.waitForTimeout(400);
    await shot(page, `up-tempo-${loc.name}-expanded-${vp.name}`);
    await context.close();
  }

  // fpack PLP
  const context = await browser.newContext({
    viewport: { width: vp.width, height: vp.height },
    colorScheme: "light",
    locale: "sv-SE",
  });
  const page = await context.newPage();
  await page.goto(`${BASE}${fpackHref}`, {
    waitUntil: "networkidle",
    timeout: 90000,
  });
  await dismissCookies(page);
  await page.waitForTimeout(800);
  await shot(page, `fpack-plp-${vp.name}`);
  await context.close();
}

await browser.close();
console.log(JSON.stringify({ fpackHref, results }, null, 2));
