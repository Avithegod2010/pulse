import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';

const BASE = process.env.PULSE_URL ?? 'http://localhost:5173';
const outDir = process.env.PULSE_SHOTS ?? 'shots';
fs.mkdirSync(outDir, { recursive: true });

const scenarios = [
  { name: '01-dark-dashboard', hash: '#/', theme: 'dark', width: 1536, height: 1024 },
  { name: '02-light-overview', hash: '#/', theme: 'light', width: 1536, height: 1024 },
  { name: '03-project-detail', hash: '#/projects/portfolio', theme: 'light', width: 1536, height: 1024 },
  { name: '04-resource-explorer', hash: '#/resources?sel=kv%3Apeek-petal-kv', theme: 'light', width: 1536, height: 1024 },
  { name: '05-usage-limits', hash: '#/usage', theme: 'light', width: 1536, height: 1024 },
  { name: '06-incidents', hash: '#/incidents?id=inc-portfolio-exception', theme: 'light', width: 1536, height: 1024 },
  { name: '07a-mobile-overview', hash: '#/', theme: 'light', width: 390, height: 844, mobile: true },
  { name: '07b-mobile-usage', hash: '#/usage', theme: 'light', width: 390, height: 844, mobile: true },
  { name: '07c-mobile-worker', hash: '#/resources?sel=worker%3Aportfolio-web', theme: 'light', width: 390, height: 844, mobile: true },
];

const filter = process.argv[2];
const browser = await chromium.launch({ channel: 'chrome', headless: true });
let failures = 0;
for (const sc of scenarios) {
  if (filter && !sc.name.includes(filter)) continue;
  const context = await browser.newContext({
    viewport: { width: sc.width, height: sc.height },
    deviceScaleFactor: 1,
    isMobile: Boolean(sc.mobile),
    hasTouch: Boolean(sc.mobile),
    colorScheme: 'light',
  });
  const page = await context.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript((t) => {
    try {
      localStorage.setItem('pulse.v1.theme', JSON.stringify(t));
      localStorage.setItem('pulse.v1.onboarded', 'true');
      localStorage.setItem('pulse.v1.feedback', JSON.stringify({ sound: false, haptics: false }));
    } catch { /* ignore */ }
  }, sc.theme);
  await page.goto(`${BASE}/${sc.hash}`, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(450);
  await page.screenshot({ path: path.join(outDir, sc.name + '.png'), fullPage: Boolean(sc.fullPage) });
  if (errors.length > 0) failures += 1;
  console.log(sc.name, '->', 'errors:', errors.length, errors.slice(0, 4).join(' | '));
  await context.close();
}
await browser.close();
console.log(failures === 0 ? 'ALL SCENARIOS RENDERED WITHOUT CONSOLE ERRORS' : `${failures} scenario(s) reported console errors`);
