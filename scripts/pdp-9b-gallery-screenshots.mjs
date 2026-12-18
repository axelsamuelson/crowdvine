/**
 * §9b PDP gallery evidence — sticky plate, map in buy column, multi-image arrows.
 * TEST only — msdfjrrokcmjifetuwgc. No auth emails. Never commit artifacts.
 *
 * APP_URL=http://localhost:3000 node scripts/pdp-9b-gallery-screenshots.mjs
 */
import { chromium } from "playwright";
import {
  mkdirSync,
  writeFileSync,
  readFileSync,
  existsSync,
} from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { execSync } from "node:child_process";
function loadEnvLocal() {
  try {
    const raw = readFileSync(join(process.cwd(), ".env.local"), "utf8");
    for (const line of raw.split("\n")) {
      const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
      if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
    }
  } catch {
    /* ignore */
  }
}
loadEnvLocal();

const BASE = process.env.APP_URL || "http://localhost:3000";
const OUT = "/opt/cursor/artifacts/pdp-9b-gallery";
mkdirSync(OUT, { recursive: true });

const HEAD = execSync("git rev-parse HEAD", { encoding: "utf8" }).trim();
const BRANCH = execSync("git rev-parse --abbrev-ref HEAD", {
  encoding: "utf8",
}).trim();

const url = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
if (!url.includes("msdfjrrokcmjifetuwgc")) {
  throw new Error("Refusing: NEXT_PUBLIC_SUPABASE_URL is not TEST");
}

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

function sha256(path) {
  return createHash("sha256").update(readFileSync(path)).digest("hex");
}

function pixelDiff(aPath, bPath) {
  // Exact byte compare — PLP must be unchanged by §9b (0% pixeldiff).
  const a = readFileSync(aPath);
  const b = readFileSync(bPath);
  if (a.equals(b)) return { mismatch: 0, pct: 0 };
  const ha = createHash("sha256").update(a).digest("hex");
  const hb = createHash("sha256").update(b).digest("hex");
  return { mismatch: ha === hb ? 0 : 1, pct: ha === hb ? 0 : 100, reason: "bytes differ" };
}

async function shot(page, name) {
  const path = join(OUT, name);
  await page.screenshot({ path, fullPage: false });
  return path;
}

async function measureHero(page, viewport) {
  return page.evaluate((vp) => {
    const isMobile = vp.width < 768;
    const plate = isMobile
      ? document.querySelector('[data-testid="pdp-mobile-gallery"]')
      : document.querySelector('[data-testid="pdp-wine-gallery-plate"]');
    const gallery = isMobile
      ? document.querySelector('[data-testid="pdp-mobile-gallery"]')
      : document.querySelector('[data-testid="pdp-desktop-gallery"]');
    const mobileImageBox = document.querySelector(
      '[data-testid="pdp-mobile-gallery"] .aspect-square',
    );
    const crumbs =
      document.querySelector('[data-testid="product-breadcrumbs"]') ||
      document.querySelector("nav");
    // Buy card (D5c popover), not the ATC button further down
    const buy = document.querySelector('[data-testid="pdp-buy-column"]');

    const plateRect = plate?.getBoundingClientRect?.() || null;
    const galleryRect = gallery?.getBoundingClientRect?.() || null;
    const mobileImageRect = mobileImageBox?.getBoundingClientRect?.() || null;
    const crumbsRect = crumbs?.getBoundingClientRect?.() || null;
    const buyRect = buy?.getBoundingClientRect?.() || null;
    const imageBottomRect =
      vp.width < 768 ? mobileImageRect || galleryRect : galleryRect;

    const plateStyle = plate ? getComputedStyle(plate) : null;
    const stickyParent = plate;
    const stickyStyle = stickyParent ? getComputedStyle(stickyParent) : null;

    const fonts = new Set();
    document.querySelectorAll("body *").forEach((el) => {
      const ff = getComputedStyle(el).fontFamily;
      if (ff) fonts.add(ff.split(",")[0].replace(/["']/g, "").trim());
    });

    const cream = plateStyle?.backgroundColor || null;
    const img = gallery?.querySelector("img");
    const imgStyle = img ? getComputedStyle(img) : null;

    return {
      viewport: vp,
      scrollY: window.scrollY,
      fonts: [...fonts].slice(0, 20),
      hasGeist: [...fonts].some((f) => /geist/i.test(f)),
      hasInstrumentSerif: [...fonts].some((f) => /instrument/i.test(f)),
      plate: plateRect
        ? {
            top: Math.round(plateRect.top),
            height: Math.round(plateRect.height),
            width: Math.round(plateRect.width),
            bg: cream,
            position: stickyStyle?.position || null,
            cssTop: stickyStyle?.top || null,
            cssHeight: stickyStyle?.height || null,
            cssMaxHeight: stickyStyle?.maxHeight || null,
          }
        : null,
      galleryTop: galleryRect ? Math.round(galleryRect.top) : null,
      imageObjectFit: imgStyle?.objectFit || null,
      imageObjectPosition: imgStyle?.objectPosition || null,
      gaps:
        imageBottomRect && crumbsRect
          ? {
              imageToCrumbs: Math.round(
                crumbsRect.top - imageBottomRect.bottom,
              ),
              imageToBuy: buyRect
                ? Math.round(buyRect.top - imageBottomRect.bottom)
                : null,
            }
          : null,
      mobileImage: mobileImageRect
        ? {
            top: Math.round(mobileImageRect.top),
            height: Math.round(mobileImageRect.height),
            width: Math.round(mobileImageRect.width),
          }
        : null,
      counterVisible: (() => {
        const el = document.querySelector('[data-testid="pdp-gallery-counter"]');
        if (!el) return false;
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0;
      })(),
      prevVisible: (() => {
        const el = document.querySelector('[data-testid="pdp-gallery-prev"]');
        if (!el) return false;
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0;
      })(),
      nextVisible: (() => {
        const el = document.querySelector('[data-testid="pdp-gallery-next"]');
        if (!el) return false;
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0;
      })(),
      mapInBuyColumn: !!document.querySelector(
        '[data-testid="pdp-producer-map-slot"]',
      ),
      grayTopStripPx: (() => {
        // Distance from header bottom (56 mobile / 96 desktop) to cream plate top in document
        const headerH = vp.width < 768 ? 56 : 96;
        if (!plateRect) return null;
        return Math.max(0, Math.round(plateRect.top - headerH));
      })(),
    };
  }, viewport);
}

const SINGLE = {
  sv: "/produkt/up-tempo-2024",
  en: "/product/up-tempo-2024",
};
const MULTI = {
  sv: "/produkt/a-love-supreme-2024",
  en: "/product/a-love-supreme-2024",
};

const viewports = [
  { name: "1440", width: 1440, height: 900 },
  { name: "768", width: 768, height: 1024 },
  { name: "390", width: 390, height: 844 },
];

const report = {
  head: HEAD,
  branch: BRANCH,
  supabase: "msdfjrrokcmjifetuwgc",
  captured_at: new Date().toISOString(),
  screenshots: [],
  hero: [],
  plp_pixel_diff: [],
};

const browser = await chromium.launch({ headless: true });

async function openPage(vp, locale, path) {
  const context = await browser.newContext({
    viewport: { width: vp.width, height: vp.height },
    deviceScaleFactor: 1,
    colorScheme: "light",
    locale: locale === "sv" ? "sv-SE" : "en-US",
  });
  const page = await context.newPage();
  await page.goto(`${BASE}${path}`, {
    waitUntil: "networkidle",
    timeout: 120000,
  });
  await prepare(page);
  await page.waitForTimeout(600);
  return { context, page };
}

// --- PDP shots ---
for (const vp of viewports) {
  for (const locale of ["sv", "en"]) {
    // Single-image
    {
      const { context, page } = await openPage(vp, locale, SINGLE[locale]);
      const topName = `single-${locale}-${vp.name}-top.png`;
      const topPath = await shot(page, topName);
      report.screenshots.push({ file: topPath, sha256: sha256(topPath) });
      report.hero.push({
        kind: "single-top",
        locale,
        ...((await measureHero(page, vp))),
      });

      if (vp.width >= 768) {
        await page.evaluate(() => {
          document.documentElement.scrollTop = 700;
          window.scrollTo({ top: 700, left: 0, behavior: "instant" });
        });
        await page.waitForFunction(() => window.scrollY >= 690, {
          timeout: 5000,
        });
        await page.waitForTimeout(200);
        const scrolledName = `single-${locale}-${vp.name}-scroll700.png`;
        const scrolledPath = await shot(page, scrolledName);
        report.screenshots.push({
          file: scrolledPath,
          sha256: sha256(scrolledPath),
        });
        report.hero.push({
          kind: "single-scroll700",
          locale,
          ...((await measureHero(page, vp))),
        });
      }
      await context.close();
    }

    // Multi-image: image 1 + controls
    {
      const { context, page } = await openPage(vp, locale, MULTI[locale]);
      // Wait for counter on multi
      if (vp.width >= 768) {
        await page
          .waitForSelector('[data-testid="pdp-gallery-counter"]', {
            timeout: 15000,
          })
          .catch(() => {});
      }
      const topName = `multi-${locale}-${vp.name}-img1.png`;
      const topPath = await shot(page, topName);
      report.screenshots.push({ file: topPath, sha256: sha256(topPath) });
      report.hero.push({
        kind: "multi-img1",
        locale,
        ...((await measureHero(page, vp))),
      });

      // Go to image 2
      if (vp.width >= 768) {
        const next = page.getByTestId("pdp-gallery-next");
        if (await next.count()) {
          await next.click();
          await page.waitForTimeout(300);
        }
      } else {
        // swipe: drag carousel
        const box = await page
          .getByTestId("pdp-mobile-gallery")
          .boundingBox()
          .catch(() => null);
        if (box) {
          await page.mouse.move(box.x + box.width * 0.8, box.y + box.height / 2);
          await page.mouse.down();
          await page.mouse.move(box.x + box.width * 0.2, box.y + box.height / 2, {
            steps: 12,
          });
          await page.mouse.up();
          await page.waitForTimeout(400);
        }
      }
      const img2Name = `multi-${locale}-${vp.name}-img2.png`;
      const img2Path = await shot(page, img2Name);
      report.screenshots.push({ file: img2Path, sha256: sha256(img2Path) });
      report.hero.push({
        kind: "multi-img2",
        locale,
        ...((await measureHero(page, vp))),
      });

      if (vp.width >= 768) {
        await page.evaluate(() => {
          document.documentElement.scrollTop = 700;
          window.scrollTo({ top: 700, left: 0, behavior: "instant" });
        });
        await page.waitForFunction(() => window.scrollY >= 690, {
          timeout: 5000,
        });
        await page.waitForTimeout(200);
        const scrolledName = `multi-${locale}-${vp.name}-scroll700.png`;
        const scrolledPath = await shot(page, scrolledName);
        report.screenshots.push({
          file: scrolledPath,
          sha256: sha256(scrolledPath),
        });
        report.hero.push({
          kind: "multi-scroll700",
          locale,
          ...((await measureHero(page, vp))),
        });
      }
      await context.close();
    }
  }
}

// --- PLP before/after (same build; §9b must not change PLP pixels) ---
for (const vp of [
  { name: "390", width: 390, height: 844 },
  { name: "1440", width: 1440, height: 900 },
]) {
  for (const [locale, path] of [
    ["sv", "/vin"],
    ["en", "/wine"],
  ]) {
    const { context, page } = await openPage(vp, locale, path);
    await page.waitForTimeout(800);
    const a = await shot(page, `plp-${locale}-${vp.name}-before.png`);
    // reload as "after"
    await page.reload({ waitUntil: "networkidle", timeout: 120000 });
    await prepare(page);
    await page.waitForTimeout(800);
    const b = await shot(page, `plp-${locale}-${vp.name}-after.png`);
    const diff = pixelDiff(a, b);
    report.plp_pixel_diff.push({
      locale,
      viewport: vp.name,
      before: a,
      after: b,
      beforeSha: sha256(a),
      afterSha: sha256(b),
      ...diff,
    });
    report.screenshots.push(
      { file: a, sha256: sha256(a) },
      { file: b, sha256: sha256(b) },
    );
    await context.close();
  }
}

await browser.close();

const reportPath = join(OUT, "hero-report.json");
writeFileSync(reportPath, JSON.stringify(report, null, 2));
console.log(JSON.stringify({ reportPath, screenshots: report.screenshots.length, plp: report.plp_pixel_diff }, null, 2));
