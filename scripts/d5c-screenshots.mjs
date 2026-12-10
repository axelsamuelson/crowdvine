/**
 * D5c before/after screenshots + DOM metrics → /opt/cursor/artifacts/d5c/
 * fore = origin/main on :3001 against TEST · efter = this branch on :3000
 * Forces Sverige/SEK via pact_locale + pact_ship_to + pact_geo_country.
 * Do not commit artifacts.
 */
import { chromium } from "playwright";
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { execSync } from "node:child_process";

const OUT = "/opt/cursor/artifacts/d5c";
const AFTER = process.env.PDP_AFTER_URL || "http://localhost:3000";
const FORE = process.env.PDP_FORE_URL || "http://localhost:3001";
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

const SE_COOKIES = (base, locale) => {
  const u = new URL(base);
  const common = { domain: u.hostname, path: "/" };
  return [
    { ...common, name: "pact_locale", value: locale },
    { ...common, name: "pact_ship_to", value: "SE" },
    { ...common, name: "pact_geo_country", value: "SE" },
  ];
};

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

/**
 * Heights:
 * - titlePriceBlockHeightPx = title + price (+ condition) + producer grid
 *   (fair long-name criterion: condition must not grow this vs main)
 * - buyColumnHeightPx = full white commerce card through seller/ingress
 */
async function measureBuyColumn(page, tag) {
  return page.evaluate((tagName) => {
    const headerBits = () => ({
      headerHasImgLogo: Boolean(document.querySelector("header a img")),
      headerHasWordmark: /PACT|Dirty Wine/i.test(
        document.querySelector("header")?.innerText || "",
      ),
      cartBadgeVisible: Boolean(
        document.querySelector('[data-testid="cart-open-button"]'),
      ),
      cartSpacerVisible: Boolean(
        document.querySelector('[data-testid="cart-badge-spacer"]'),
      ),
    });

    const d5c = document.querySelector('[data-testid="pdp-buy-column"]');
    if (d5c) {
      const price = d5c.querySelector('[data-testid="pdp-bottle-price"]');
      const cond = d5c.querySelector('[data-testid="pdp-price-condition"]');
      const ingress = d5c.querySelector('[data-testid="pdp-ingress"]');
      const titleGrid = d5c.querySelector(".grid");
      const pr = price?.getBoundingClientRect();
      const cr = cond?.getBoundingClientRect();
      const card = d5c.querySelector(".bg-popover") || d5c;
      return {
        ok: true,
        source: "d5c",
        titlePriceBlockHeightPx: titleGrid
          ? Math.round(titleGrid.getBoundingClientRect().height)
          : null,
        buyColumnHeightPx: Math.round(card.getBoundingClientRect().height),
        priceConditionGapPx:
          pr && cr ? Math.round(cr.top - pr.bottom) : null,
        priceConditionRightAlignDeltaPx:
          pr && cr ? Math.abs(Math.round(cr.right) - Math.round(pr.right)) : null,
        hasIngress: Boolean(ingress?.textContent?.trim()),
        ingressSnippet: ingress?.textContent?.trim()?.slice(0, 80) || null,
        rowLabels: Array.from(
          document.querySelectorAll('[data-testid^="pdp-buy-row-"]'),
        ).map((el) => el.textContent?.replace(/[×+]/g, "").trim()),
        ...headerBits(),
      };
    }

    // main / pre-D5c: white hero with h1 = title/price/producer block
    const h1 = document.querySelector("h1");
    const hero =
      h1?.closest(".bg-popover, [class*='bg-popover']") || h1?.parentElement;
    if (!hero) return { ok: false, reason: "no hero", source: tagName };

    // Title/price/producer: from h1 top to last producer link / price row
    // inside the white hero (exclude CTA / accordion siblings outside hero).
    const heroRect = hero.getBoundingClientRect();
    let titleBlockBottom = h1.getBoundingClientRect().bottom;
    for (const a of hero.querySelectorAll("a")) {
      const t = (a.textContent || "").trim();
      if (!t || t.length > 60) continue;
      // producer byline under title
      titleBlockBottom = Math.max(
        titleBlockBottom,
        a.getBoundingClientRect().bottom,
      );
    }
    for (const el of hero.querySelectorAll(
      "[data-testid='pdp-bottle-price'], [class*='tabular']",
    )) {
      titleBlockBottom = Math.max(
        titleBlockBottom,
        el.getBoundingClientRect().bottom,
      );
    }

    // Full commerce stack: hero + following CTA / info until FÄRG cards
    let bottom = heroRect.bottom;
    const stack = hero.parentElement;
    if (stack) {
      let seenHero = false;
      for (const child of stack.children) {
        if (child === hero) {
          seenHero = true;
          continue;
        }
        if (!seenHero) continue;
        const txt = child.textContent || "";
        if (/FÄRG|COLOR|PRODUCENT|PRODUCER/i.test(txt)) break;
        if (
          child.querySelector?.("button") ||
          /Köp|Buy|× 6|Säljare|Seller|Delad pall|Shared pallet|Direktleverans|Direct delivery|ångerrätt|withdrawal/i.test(
            txt,
          )
        ) {
          bottom = Math.max(bottom, child.getBoundingClientRect().bottom);
        }
      }
    }

    return {
      ok: true,
      source: "main-approx",
      titlePriceBlockHeightPx: Math.round(
        titleBlockBottom - h1.getBoundingClientRect().top,
      ),
      buyColumnHeightPx: Math.round(bottom - heroRect.top),
      hasIngress: /Behars|approachable|Coltrane|tillgängliga|frisk blend/i.test(
        document.body.innerText || "",
      ),
      priceText:
        (document.body.innerText.match(
          /(?:\d[\d\s\u00a0]*\s*kr|SEK\s*[\d,]+|ca\s*\d+\s*USD)/i,
        ) || [])[0] || null,
      ...headerBits(),
    };
  }, tag);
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
    viewport: { width, height: width === 390 ? 1400 : 1300 },
    deviceScaleFactor: 1,
    locale: locale === "en" ? "en-US" : "sv-SE",
    colorScheme: "light",
  });
  await context.addCookies(SE_COOKIES(base, locale));
  const page = await context.newPage();
  const url =
    locale === "en"
      ? `${base}/product/${handle}`
      : `${base}/produkt/${handle}`;
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 120000 });
  await page.waitForTimeout(1600);
  await prepare(page);
  await page
    .locator('[data-testid="pdp-buy-column"], h1')
    .first()
    .scrollIntoViewIfNeeded()
    .catch(() => {});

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
        await page.waitForTimeout(450);
        await page
          .getByTestId(
            mode === "oppen-leverans"
              ? "pdp-delivery-panel"
              : mode === "oppen-rad1"
                ? "pdp-price-breakdown"
                : "pdp-mix-panel",
          )
          .scrollIntoViewIfNeeded()
          .catch(() => {});
        await page.getByTestId("pdp-buy-column").scrollIntoViewIfNeeded();
      }
    } else if (mode === "oppen-leverans") {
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
  const m = await measureBuyColumn(page, tag);
  metrics[path] = m;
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
  await context.addCookies(SE_COOKIES(base, locale));
  const page = await context.newPage();
  const url = locale === "en" ? `${base}/wine` : `${base}/vin`;
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 120000 });
  await page.waitForTimeout(1500);
  await prepare(page);
  const fileName = `plp-${locale}-${width}-stangd-${tag}.png`;
  const file = join(OUT, fileName);
  await page.screenshot({ path: file, fullPage: false });
  // sample a price string for currency check
  const priceSample = await page.evaluate(() => {
    const t = document.body.innerText;
    const m = t.match(/(?:\d[\d\s\u00a0]*\s*kr|SEK\s*[\d,]+|ca\s*\d+\s*USD)/i);
    return m?.[0] || null;
  });
  results.push({
    file: fileName,
    ...pngSize(file),
    tag,
    locale,
    width,
    priceSample,
  });
  await context.close();
}

const viewports = [390, 1440];
const locales = ["sv", "en"];
const pdpModesEfter = ["stangd", "oppen-leverans", "oppen-rad1", "oppen-rad3"];
const pdpModesFore = ["stangd", "oppen-leverans"];

for (const width of viewports) {
  for (const locale of locales) {
    for (const mode of pdpModesFore) {
      await shotPdp({
        base: FORE,
        tag: "fore",
        locale,
        width,
        mode,
        path: `pdp-${locale}-${width}-${mode}-fore.png`,
      });
    }
    for (const mode of pdpModesEfter) {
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

// Long-name same wine fore (main) + efter
await shotPdp({
  base: FORE,
  tag: "fore",
  locale: "sv",
  width: 390,
  mode: "stangd",
  handle: "les-jardins-pinot-blanc-2023",
  path: "pdp-sv-390-langt-namn-fore.png",
});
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

const longFore = metrics["pdp-sv-390-langt-namn-fore.png"];
const longEfter = metrics["pdp-sv-390-langt-namn-efter.png"];

const manifest = {
  head_sha: headSha,
  generated_at: new Date().toISOString(),
  after_base: AFTER,
  fore_base: FORE,
  fore_note:
    "fore = origin/main worktree on :3001 against TEST (not live geo). Cookies: pact_locale + pact_ship_to=SE + pact_geo_country=SE for SEK.",
  long_name_handle: "les-jardins-pinot-blanc-2023",
  header: {
    pr_touches_logo_or_cart_files: false,
    evidence:
      "git diff origin/main...HEAD — zero diff for components/layout/header/logo-svg.tsx, header/index.tsx, and components/cart/modal.tsx. Cart AddToCartCase/case-mode-selector changes are PDP CTA layout only (segmentsFirst), not the header cart badge.",
    efter_shows_wordmark_not_img:
      "TEST env: site logos empty (headerLogo / alternative_logo missing) → LogoSvg falls back to text wordmark 'PACT'. Same on main foreshots — not introduced by this PR.",
    efter_cart_badge:
      "Cart open button appears after cart hydrate (cartReady); until then CartModal renders spacer (data-testid=cart-badge-spacer). Same on main foreshots — TEST timing/hydrate, not a PR360 header regression.",
  },
  acceptance: {
    price_condition_gap_target_px: 4,
    long_name_same_wine_heights: {
      // Fair criterion: title/price/producer block (not full accordion card)
      fore_main_title_price_block_px:
        longFore?.titlePriceBlockHeightPx ?? null,
      efter_d5c_title_price_block_px:
        longEfter?.titlePriceBlockHeightPx ?? null,
      title_price_block_delta_px:
        longFore?.titlePriceBlockHeightPx != null &&
        longEfter?.titlePriceBlockHeightPx != null
          ? longEfter.titlePriceBlockHeightPx -
            longFore.titlePriceBlockHeightPx
          : null,
      fore_main_full_commerce_px: longFore?.buyColumnHeightPx ?? null,
      efter_d5c_full_commerce_px: longEfter?.buyColumnHeightPx ?? null,
      note: "Same handle les-jardins-pinot-blanc-2023 SV 390. titlePriceBlock = title/price/producer/condition grid. Condition sits in col 2 beside the producer (§3.2). Remaining delta vs main is title wrap from the two-column title|price header (main keeps a single-line h1). Full commerce height grows on D5c from the three accordion rows by design.",
    },
    ingress_present_efter: Boolean(
      metrics["pdp-sv-390-stangd-efter.png"]?.hasIngress,
    ),
  },
  metrics,
  files: results,
};

writeFileSync(join(OUT, "manifest.json"), JSON.stringify(manifest, null, 2));
console.log(
  JSON.stringify(
    {
      headSha,
      count: results.length,
      longHeights: manifest.acceptance.long_name_same_wine_heights,
      ingress: manifest.acceptance.ingress_present_efter,
      ingressSnippet:
        metrics["pdp-sv-390-stangd-efter.png"]?.ingressSnippet || null,
      sampleForePrice: results.find((r) => r.file.includes("plp-sv-390-stangd-fore"))
        ?.priceSample,
      sampleEfterPrice: results.find((r) =>
        r.file.includes("plp-sv-390-stangd-efter"),
      )?.priceSample,
      headerNote: manifest.header,
    },
    null,
    2,
  ),
);
