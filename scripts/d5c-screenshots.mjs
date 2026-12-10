/**
 * D5c before/after screenshots + DOM metrics → /opt/cursor/artifacts/d5c/
 * fore = live pactwines.com · efter = local branch (TEST). Do not commit.
 */
import { chromium } from "playwright";
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { execSync } from "node:child_process";

const OUT = "/opt/cursor/artifacts/d5c";
const AFTER = process.env.PDP_BASE_URL || "http://localhost:3000";
const FORE = "https://www.pactwines.com";
mkdirSync(OUT, { recursive: true });

const headSha = execSync("git rev-parse HEAD", {
  cwd: "/agent/repos/crowdvine",
  encoding: "utf8",
}).trim();

const HIDE_N = `
  #devtools-indicator, [data-next-badge-root], [data-nextjs-toast],
  nextjs-portal, [data-nextjs-dev-tools-button] {
    display: none !important; visibility: hidden !important;
  }
`;

async function dismissCookies(page) {
  for (const text of ["Acceptera", "Godkänn", "Accept all", "Accept"]) {
    const btn = page.locator(`button:has-text("${text}")`).first();
    if (await btn.isVisible().catch(() => false)) {
      await btn.click().catch(() => {});
      break;
    }
  }
}

async function prepare(page) {
  await page.addStyleTag({ content: HIDE_N }).catch(() => {});
  await dismissCookies(page);
}

function pngSize(path) {
  const buf = readFileSync(path);
  return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
}

async function measureBuyColumn(page) {
  return page.evaluate(() => {
    const col = document.querySelector('[data-testid="pdp-buy-column"]');
    const priceWrap = col?.querySelector(".justify-self-end");
    const price = priceWrap?.querySelector(".whitespace-nowrap");
    const cond = document.querySelector('[data-testid="pdp-price-condition"]');
    const seller = document.querySelector('[data-testid="pdp-seller-line"]');
    if (!col || !price || !cond) {
      return { ok: false, reason: "missing nodes" };
    }
    const pr = price.getBoundingClientRect();
    const cr = cond.getBoundingClientRect();
    const gap = Math.round(cr.top - pr.bottom);
    const rightDelta = Math.abs(Math.round(cr.right) - Math.round(pr.right));
    const colH = Math.round(col.getBoundingClientRect().height);
    const delivery = document.querySelector('[data-testid="pdp-delivery-panel"]');
    let deliveryText = delivery?.innerText || "";
    const hasBroken23 =
      /2–\s*$/m.test(deliveryText) || /2–\n/.test(deliveryText);
    const sellerText = seller?.innerText || "";
    return {
      ok: true,
      priceConditionGapPx: gap,
      priceConditionRightAlignDeltaPx: rightDelta,
      buyColumnHeightPx: colH,
      deliveryHasBroken23: hasBroken23,
      sellerEndsWithWithdrawalAlone: /of\s*$/i.test(sellerText.split("\n").slice(-2)[0] || ""),
      sellerText,
      rowLabels: Array.from(
        document.querySelectorAll('[data-testid^="pdp-buy-row-"]'),
      ).map((el) => el.textContent?.replace(/[×+]/g, "").trim()),
    };
  });
}

const browser = await chromium.launch({ headless: true });
const results = [];
const metrics = {};

async function shotPdp({
  base,
  tag,
  locale,
  width,
  path,
  mode,
  handle = "a-love-supreme-2024",
}) {
  const context = await browser.newContext({
    viewport: { width, height: width === 390 ? 1100 : 1200 },
    deviceScaleFactor: 1,
    locale: locale === "en" ? "en-US" : "sv-SE",
    colorScheme: "light",
  });
  const page = await context.newPage();
  const url =
    locale === "en"
      ? `${base}/product/${handle}`
      : `${base}/produkt/${handle}`;
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 120000 });
  await page.waitForTimeout(1500);
  await prepare(page);
  // Scroll buy column into view on mobile
  const buy = page.locator('[data-testid="pdp-buy-column"], h1').first();
  await buy.scrollIntoViewIfNeeded().catch(() => {});

  if (mode !== "stangd") {
    if (tag === "efter") {
      const map = {
        "oppen-leverans": "delivery",
        "oppen-rad1": "box",
        "oppen-rad3": "mix",
      };
      const id = map[mode];
      if (id) {
        await page.getByTestId(`pdp-buy-row-${id}`).click();
        await page.waitForTimeout(400);
      }
    } else if (mode === "oppen-leverans") {
      // Live/main: expand the legacy price line if present.
      const control = page.getByRole("button", {
        name: /Vad priset innehåller|What's in the price/i,
      });
      if (await control.count()) {
        await control.first().click().catch(() => {});
        await page.waitForTimeout(400);
      }
    }
  }

  const file = join(OUT, path);
  await page.screenshot({ path: file, fullPage: false });
  const size = pngSize(file);
  let m = null;
  if (tag === "efter") {
    m = await measureBuyColumn(page);
    metrics[path] = m;
  }
  results.push({ file: path, ...size, tag, mode, locale, width, metrics: m });
  await context.close();
}

async function shotPlp({ base, tag, locale, width }) {
  const context = await browser.newContext({
    viewport: { width, height: width === 390 ? 1100 : 1200 },
    deviceScaleFactor: 1,
    locale: locale === "en" ? "en-US" : "sv-SE",
    colorScheme: "light",
  });
  const page = await context.newPage();
  const url = locale === "en" ? `${base}/wine` : `${base}/vin`;
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 120000 });
  await page.waitForTimeout(1500);
  await prepare(page);
  const fileName = `plp-${locale}-${width}-stangd-${tag}.png`;
  const file = join(OUT, fileName);
  await page.screenshot({ path: file, fullPage: false });
  results.push({ file: fileName, ...pngSize(file), tag, locale, width });
  await context.close();
}

const viewports = [390, 1440];
const locales = ["sv", "en"];
const pdpModes = ["stangd", "oppen-leverans", "oppen-rad1", "oppen-rad3"];

for (const width of viewports) {
  for (const locale of locales) {
    for (const mode of ["stangd", "oppen-leverans"]) {
      await shotPdp({
        base: FORE,
        tag: "fore",
        locale,
        width,
        mode,
        path: `pdp-${locale}-${width}-${mode}-fore.png`,
      });
    }
    for (const mode of pdpModes) {
      await shotPdp({
        base: AFTER,
        tag: "efter",
        locale,
        width,
        mode,
        path: `pdp-${locale}-${width}-${mode}-efter.png`,
      });
    }
    await shotPlp({ base: FORE, tag: "fore", locale, width });
    await shotPlp({ base: AFTER, tag: "efter", locale, width });
  }
}

// Long name test SV 390 efter
await shotPdp({
  base: AFTER,
  tag: "efter",
  locale: "sv",
  width: 390,
  mode: "stangd",
  handle: "les-jardins-pinot-blanc-2023",
  path: "pdp-sv-390-langt-namn-efter.png",
});

await browser.close();

const manifest = {
  head_sha: headSha,
  generated_at: new Date().toISOString(),
  after_base: AFTER,
  fore_base: FORE,
  long_name_handle: "les-jardins-pinot-blanc-2023",
  note: "Les Chillois not in TEST; used longest available title.",
  acceptance: {
    price_condition_gap_target_px: 4,
    notes: [
      "priceConditionGapPx should be 4",
      "priceConditionRightAlignDeltaPx should be ~0",
      "deliveryHasBroken23 should be false",
      "row 2 label Leverans/Delivery only",
    ],
  },
  metrics,
  files: results,
};

writeFileSync(join(OUT, "manifest.json"), JSON.stringify(manifest, null, 2));
console.log(JSON.stringify({ headSha, count: results.length, metricsSummary: Object.fromEntries(Object.entries(metrics).map(([k,v]) => [k, v && { gap: v.priceConditionGapPx, right: v.priceConditionRightAlignDeltaPx, h: v.buyColumnHeightPx, broken23: v.deliveryHasBroken23, rows: v.rowLabels }])) }, null, 2));
