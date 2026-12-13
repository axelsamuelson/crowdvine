/**
 * v5 screenshots — exact viewports 390 / 1024 / 1440, SV+EN closed+expanded,
 * plus fpack PLP. Hides Next.js Dev Tools "N". Writes to
 * /opt/cursor/artifacts/pdp-prisrad/v5/ — do not commit.
 */
import { chromium } from "playwright";
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { execFileSync } from "node:child_process";

const OUT = "/opt/cursor/artifacts/pdp-prisrad/v5";
const BASE = process.env.PDP_BASE_URL || "http://localhost:3000";

mkdirSync(OUT, { recursive: true });

const HIDE_NEXT_N = `
  #devtools-indicator,
  [data-next-badge-root],
  [data-nextjs-toast],
  nextjs-portal,
  [data-nextjs-dev-tools-button] {
    display: none !important;
    visibility: hidden !important;
    opacity: 0 !important;
    pointer-events: none !important;
  }
`;

async function dismissCookies(page) {
  const cookieBtn = page.locator(
    'button:has-text("Acceptera"), button:has-text("Godkänn"), button:has-text("Accept")',
  );
  if (await cookieBtn.first().isVisible().catch(() => false)) {
    await cookieBtn.first().click().catch(() => {});
  }
}

async function prepare(page) {
  await page.addStyleTag({ content: HIDE_NEXT_N });
  await dismissCookies(page);
}

function pngSize(path) {
  // PNG IHDR: width/height at bytes 16-23 big-endian
  const buf = readFileSync(path);
  const w = buf.readUInt32BE(16);
  const h = buf.readUInt32BE(20);
  return { w, h };
}

const browser = await chromium.launch({ headless: true });
const results = [];

const probe = await browser.newPage();
await probe.goto(`${BASE}/produkt/a-love-supreme-2024`, {
  waitUntil: "networkidle",
  timeout: 90000,
});
await prepare(probe);
const fpackHref =
  (await probe
    .locator('[data-testid="pdp-six-pack-linked"] a')
    .first()
    .getAttribute("href")
    .catch(() => null)) || "/vin?fpack=blandlada-languedoc";
await probe.close();

const viewports = [
  { name: "390", width: 390, height: 1000 },
  { name: "1024", width: 1024, height: 1100 },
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
      deviceScaleFactor: 1,
      colorScheme: "light",
      locale: loc.locale,
    });
    const page = await context.newPage();
    await page.goto(`${BASE}${loc.path}`, {
      waitUntil: "networkidle",
      timeout: 90000,
    });
    await prepare(page);
    const price = page.locator("text=/Inkl\\. moms|Incl\\. VAT/").first();
    if (await price.count()) await price.scrollIntoViewIfNeeded().catch(() => {});

    const closed = join(OUT, `up-tempo-${loc.name}-closed-${vp.name}.png`);
    await page.screenshot({ path: closed, fullPage: false });
    results.push({ file: closed, ...pngSize(closed) });

    const control = page.getByRole("button", {
      name: /Vad priset innehåller|What's in the price/i,
    });
    await control.first().click();
    await page.waitForSelector('[data-testid="pdp-price-breakdown"]', {
      timeout: 10000,
    });
    await page.waitForTimeout(500);
    // Keep price line + example in frame
    await page
      .getByTestId("pdp-price-breakdown")
      .scrollIntoViewIfNeeded()
      .catch(() => {});

    const expanded = join(OUT, `up-tempo-${loc.name}-expanded-${vp.name}.png`);
    await page.screenshot({ path: expanded, fullPage: false });
    results.push({ file: expanded, ...pngSize(expanded) });

    // Sanity: example should include this wine's price, not 496
    const breakdownText = await page.getByTestId("pdp-price-breakdown").innerText();
    results[results.length - 1].exampleHas496 = /496/.test(breakdownText);
    results[results.length - 1].exampleSnippet = breakdownText
      .split("\n")
      .find((l) => /Exempel|Example/.test(l))
      ?.slice(0, 120);

    await context.close();
  }

  const context = await browser.newContext({
    viewport: { width: vp.width, height: vp.height },
    deviceScaleFactor: 1,
    colorScheme: "light",
    locale: "sv-SE",
  });
  const page = await context.newPage();
  await page.goto(`${BASE}${fpackHref}`, {
    waitUntil: "networkidle",
    timeout: 90000,
  });
  await prepare(page);
  await page.waitForTimeout(800);
  const fpackFile = join(OUT, `fpack-plp-${vp.name}.png`);
  await page.screenshot({ path: fpackFile, fullPage: false });
  results.push({ file: fpackFile, ...pngSize(fpackFile), fpackHref });
  await context.close();
}

await browser.close();

const bad = results.filter(
  (r) =>
    (r.file.includes("-1440") && r.w !== 1440) ||
    (r.file.includes("-1024") && r.w !== 1024) ||
    (r.file.includes("-390") && r.w !== 390),
);
console.log(
  JSON.stringify(
    { fpackHref, count: results.length, badDimensions: bad, results },
    null,
    2,
  ),
);
if (bad.length) process.exit(1);
