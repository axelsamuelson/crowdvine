import { chromium } from 'playwright';
import fs from 'fs';

const COOKIES = [
  { name: 'pact_ship_to', value: 'SE', domain: '.pactwines.com', path: '/' },
  { name: 'pact_geo_country', value: 'SE', domain: '.pactwines.com', path: '/' },
];

async function shot(page, path) {
  await page.screenshot({ path, fullPage: false });
  console.log('saved', path);
}

async function runBefore() {
  const browser = await chromium.launch({ headless: true });
  const out = '/opt/cursor/artifacts/meny-b/before';

  // Desktop 1440
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'light', locale: 'sv-SE' });
    await ctx.addCookies(COOKIES.map(c => ({ ...c, url: 'https://pactwines.com' })));
    const page = await ctx.newPage();
    await page.emulateMedia({ colorScheme: 'light' });
    await page.goto('https://pactwines.com/vin', { waitUntil: 'networkidle', timeout: 60000 });
    await page.waitForTimeout(800);
    // open mega
    const chev = page.locator('[aria-controls]').filter({ has: page.locator('svg') }).first();
    // hover shop
    const shop = page.getByRole('link', { name: /Alla naturviner/i }).first();
    await shop.hover();
    await page.waitForTimeout(500);
    await shot(page, `${out}/desktop-1440-menu-open.png`);
    await page.goto('https://pactwines.com/vin', { waitUntil: 'domcontentloaded' });
    await shot(page, `${out}/desktop-1440-plp-vin.png`);
    // PDP
    await page.goto('https://pactwines.com/produkt/l-2023', { waitUntil: 'domcontentloaded', timeout: 60000 }).catch(()=>{});
    await page.waitForTimeout(500);
    await shot(page, `${out}/desktop-1440-pdp.png`);
    await ctx.close();
  }

  // Mobile 390
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: 'light', locale: 'sv-SE', isMobile: true, hasTouch: true });
    await ctx.addCookies(COOKIES.map(c => ({ ...c, url: 'https://pactwines.com' })));
    const page = await ctx.newPage();
    await page.goto('https://pactwines.com/vin', { waitUntil: 'networkidle', timeout: 60000 });
    await page.waitForTimeout(500);
    const meny = page.getByRole('button', { name: /Meny|Öppna meny/i }).first();
    await meny.click();
    await page.waitForTimeout(600);
    await shot(page, `${out}/mobile-390-menu-open.png`);
    await page.goto('https://pactwines.com/vin', { waitUntil: 'domcontentloaded' });
    await shot(page, `${out}/mobile-390-plp-vin.png`);
    await page.goto('https://pactwines.com/produkt/l-2023', { waitUntil: 'domcontentloaded', timeout: 60000 }).catch(()=>{});
    await page.waitForTimeout(500);
    await shot(page, `${out}/mobile-390-pdp.png`);
    await ctx.close();
  }

  await browser.close();
  console.log('before done', fs.readdirSync(out));
}

runBefore().catch(e => { console.error(e); process.exit(1); });
