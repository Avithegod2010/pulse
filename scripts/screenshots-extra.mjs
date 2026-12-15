import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';

const BASE = process.env.PULSE_URL ?? 'http://localhost:5173';
const outDir = 'shots';
fs.mkdirSync(outDir, { recursive: true });

const scenarios = [
  { name: 'x-1024-overview-light', hash: '#/', theme: 'light', width: 1024, height: 768 },
  { name: 'x-1024-overview-dark', hash: '#/', theme: 'dark', width: 1024, height: 768 },
  { name: 'x-1024-project-light', hash: '#/projects/portfolio', theme: 'light', width: 1024, height: 768 },
  { name: 'x-768-overview-light', hash: '#/', theme: 'light', width: 768, height: 1024 },
  { name: 'x-768-project-light', hash: '#/projects/portfolio', theme: 'light', width: 768, height: 1024 },
  { name: 'x-768-resources-light', hash: '#/resources', theme: 'light', width: 768, height: 1024 },
  { name: 'x-dark-projects', hash: '#/projects', theme: 'dark', width: 1536, height: 1024 },
  { name: 'x-dark-project-detail', hash: '#/projects/portfolio', theme: 'dark', width: 1536, height: 1024, fullPage: true },
  { name: 'x-dark-resources', hash: '#/resources', theme: 'dark', width: 1536, height: 1024 },
  { name: 'x-dark-usage', hash: '#/usage', theme: 'dark', width: 1536, height: 1024 },
  { name: 'x-dark-incidents', hash: '#/incidents?id=inc-portfolio-exception', theme: 'dark', width: 1536, height: 1024 },
  { name: 'x-light-connections', hash: '#/connections', theme: 'light', width: 1536, height: 1024, fullPage: true },
  { name: 'x-dark-connections', hash: '#/connections', theme: 'dark', width: 1536, height: 1024, fullPage: true },
  { name: 'x-dark-mobile-overview', hash: '#/', theme: 'dark', width: 390, height: 844, mobile: true },
  { name: 'x-light-mobile-projects', hash: '#/projects', theme: 'light', width: 390, height: 844, mobile: true, fullPage: true },
  { name: 'x-light-mobile-resources', hash: '#/resources', theme: 'light', width: 390, height: 844, mobile: true },
  { name: 'x-light-mobile-incidents', hash: '#/incidents', theme: 'light', width: 390, height: 844, mobile: true },
  { name: 'x-light-usage-warning', hash: '#/usage?meter=kv-writes', theme: 'light', width: 1536, height: 1024 },
  { name: 'x-light-incident-warning', hash: '#/incidents?id=inc-kv-writes', theme: 'light', width: 1536, height: 1024 },
  { name: 'x-light-imported-overview', hash: '#/', theme: 'light', width: 1536, height: 1024, imported: true },
  { name: 'x-tour-welcome', hash: '#/', theme: 'dark', width: 390, height: 844, mobile: true, tour: true },
  { name: 'x-help-light', hash: '#/help', theme: 'light', width: 1536, height: 1024, fullPage: true },
  { name: 'x-dark-mobile-help', hash: '#/help', theme: 'dark', width: 390, height: 844, mobile: true, fullPage: true },
  { name: 'x-dark-mobile-projects', hash: '#/projects', theme: 'dark', width: 390, height: 844, mobile: true },
  { name: 'x-dark-mobile-usage', hash: '#/usage', theme: 'dark', width: 390, height: 844, mobile: true },
  { name: 'x-light-mobile-connections', hash: '#/connections', theme: 'light', width: 390, height: 844, mobile: true },
  { name: 'x-light-mobile-project', hash: '#/projects/portfolio', theme: 'light', width: 390, height: 844, mobile: true },
  { name: 'x-dark-mobile-project', hash: '#/projects/portfolio', theme: 'dark', width: 390, height: 844, mobile: true },
  { name: 'x-theme-ocean-mobile', hash: '#/', theme: 'ocean', width: 390, height: 844, mobile: true },
  { name: 'x-theme-forest-mobile', hash: '#/', theme: 'forest', width: 390, height: 844, mobile: true },
  { name: 'x-theme-ember-mobile', hash: '#/usage', theme: 'ember', width: 390, height: 844, mobile: true },
  { name: 'x-theme-plum-mobile', hash: '#/incidents', theme: 'plum', width: 390, height: 844, mobile: true },
  { name: 'x-theme-sand-mobile', hash: '#/', theme: 'sand', width: 390, height: 844, mobile: true },
  { name: 'x-theme-paper-mobile', hash: '#/projects', theme: 'paper', width: 390, height: 844, mobile: true },
  { name: 'x-theme-ocean-desktop', hash: '#/', theme: 'ocean', width: 1536, height: 1024 },
  { name: 'x-theme-sand-desktop', hash: '#/', theme: 'sand', width: 1536, height: 1024 },
  { name: 'x-theme-ocean-connections', hash: '#/connections', theme: 'ocean', width: 1536, height: 1024, fullPage: true },
  { name: 'x-theme-forest-sheet', hash: '#/', theme: 'forest', width: 390, height: 844, mobile: true, openSheet: true },
  { name: 'x-theme-plum-mobile-settings', hash: '#/connections', theme: 'plum', width: 390, height: 844, mobile: true },
];

const filter = process.argv[2];
const demoText = fs.existsSync('shots/demo-export.json') ? fs.readFileSync('shots/demo-export.json', 'utf8') : null;
const browser = await chromium.launch({ channel: 'chrome', headless: true });
for (const sc of scenarios) {
  if (filter && !sc.name.includes(filter)) continue;
  const context = await browser.newContext({ viewport: { width: sc.width, height: sc.height }, isMobile: Boolean(sc.mobile), hasTouch: Boolean(sc.mobile), colorScheme: 'light' });
  const page = await context.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript((opts) => {
    try {
      if (!localStorage.getItem('pulse.v1.theme')) localStorage.setItem('pulse.v1.theme', JSON.stringify(opts.theme));
      if (!opts.tour) {
        localStorage.setItem('pulse.v1.onboarded', 'true');
        localStorage.setItem('pulse.v1.feedback', JSON.stringify({ sound: false, haptics: false }));
      }
    } catch {}
  }, { theme: sc.theme, tour: Boolean(sc.tour) });
  await page.goto(BASE + '/' + sc.hash, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  if (sc.imported && demoText) {
    await page.goto(BASE + '/#/connections', { waitUntil: 'load' });
    await page.waitForTimeout(250);
    await page.setInputFiles('#snapshot-file-input', { name: 'demo-export.json', mimeType: 'application/json', buffer: Buffer.from(demoText) });
    await page.waitForTimeout(350);
    await page.goto(BASE + '/' + sc.hash, { waitUntil: 'load' });
  }
  if (sc.openSheet) {
    await page.locator('.mobile-header button[aria-label="Menu and settings"]').click();
    await page.waitForTimeout(450);
  } else {
    await page.waitForTimeout(450);
  }
  await page.screenshot({ path: path.join(outDir, sc.name + '.png'), fullPage: Boolean(sc.fullPage) });
  console.log(sc.name, 'errors:', errors.length, errors.slice(0, 2).join(' | '));
  await context.close();
}
await browser.close();
