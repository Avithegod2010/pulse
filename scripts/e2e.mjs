import { chromium } from 'playwright-core';
import fs from 'node:fs';

const BASE = process.env.PULSE_URL ?? 'http://localhost:5173';
const results = [];
let consoleErrors = [];

function check(name, cond, detail = '') {
  results.push({ name, ok: Boolean(cond), detail });
  console.log((cond ? 'PASS' : 'FAIL') + '  ' + name + (cond || !detail ? '' : '  :: ' + detail));
}

async function openPage(browser, opts = {}) {
  const context = await browser.newContext({
    viewport: { width: opts.width ?? 1536, height: opts.height ?? 1024 },
    isMobile: Boolean(opts.mobile),
    hasTouch: Boolean(opts.mobile),
    colorScheme: 'light',
    acceptDownloads: true,
  });
  const page = await context.newPage();
  page.on('console', (m) => { if (m.type() === 'error') { const url = m.location()?.url ?? ''; if (!url.includes('/api/snapshot') && !m.text().includes('/api/snapshot')) consoleErrors.push(m.text() + ' @ ' + url); } });
  page.on('pageerror', (e) => consoleErrors.push(String(e)));
  if (opts.theme) {
    await page.addInitScript((t) => { try { if (!localStorage.getItem('pulse.v1.theme')) localStorage.setItem('pulse.v1.theme', JSON.stringify(t)); } catch {} }, opts.theme);
  }
  if (opts.storage) {
    await page.addInitScript((s) => { try { for (const [k, v] of Object.entries(s)) if (!localStorage.getItem(k)) localStorage.setItem(k, v); } catch {} }, opts.storage);
  }
  if (!opts.tour) {
    await page.addInitScript(() => { try { if (!localStorage.getItem('pulse.v1.onboarded')) localStorage.setItem('pulse.v1.onboarded', 'true'); } catch {} });
  }
  if (!opts.feedback) {
    await page.addInitScript(() => { try { if (!localStorage.getItem('pulse.v1.feedback')) localStorage.setItem('pulse.v1.feedback', JSON.stringify({ sound: false, haptics: false })); } catch {} });
  }
  await page.goto(BASE + '/' + (opts.hash ?? '#/'), { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(250);
  return { context, page };
}

const browser = await chromium.launch({ channel: 'chrome', headless: true });

/* ============================ 1. Theme persistence ======================== */
{
  const { context, page } = await openPage(browser, { theme: 'dark' });
  const theme0 = await page.evaluate(() => document.documentElement.dataset.theme);
  check('default dark theme renders the dark dashboard', theme0 === 'dark' && (await page.locator('h1').innerText()) === 'Dashboard');
  await page.getByRole('button', { name: 'Switch to light theme' }).click();
  await page.waitForTimeout(120);
  check('theme toggle switches to light', (await page.evaluate(() => document.documentElement.dataset.theme)) === 'light');
  check('light overview shows Overview title + stat strip', (await page.locator('h1').innerText()) === 'Overview' && (await page.locator('.stat-strip').isVisible()));
  await page.reload({ waitUntil: 'load' });
  await page.waitForTimeout(200);
  check('theme preference persists after reload', (await page.evaluate(() => document.documentElement.dataset.theme)) === 'light');
  // Settings has the full theme gallery (8 presets + System)
  await page.goto(BASE + '/#/connections', { waitUntil: 'load' });
  await page.waitForTimeout(300);
  check('settings shows the theme gallery with 9 choices', (await page.locator('section[aria-labelledby="conn-theme-title"] .theme-card').count()) === 9);
  await page.getByRole('button', { name: /Ocean/ }).click();
  await page.waitForTimeout(180);
  const oceanState = await page.evaluate(() => ({ id: document.documentElement.dataset.themeId, mode: document.documentElement.dataset.theme, bg: getComputedStyle(document.documentElement).getPropertyValue('--bg').trim().toUpperCase() }));
  check('Ocean theme applies its own dark palette', oceanState.id === 'ocean' && oceanState.mode === 'dark' && oceanState.bg === '#07131C', JSON.stringify(oceanState));
  await page.reload({ waitUntil: 'load' });
  await page.waitForTimeout(250);
  check('custom theme persists after reload', (await page.evaluate(() => document.documentElement.dataset.themeId)) === 'ocean');
  await page.waitForTimeout(200);
  await page.getByRole('button', { name: /Sand/ }).click();
  await page.waitForTimeout(180);
  const sandState = await page.evaluate(() => ({ id: document.documentElement.dataset.themeId, mode: document.documentElement.dataset.theme, bg: getComputedStyle(document.documentElement).getPropertyValue('--bg').trim().toUpperCase() }));
  check('Sand theme applies its own light palette', sandState.id === 'sand' && sandState.mode === 'light' && sandState.bg === '#FBF5EA', JSON.stringify(sandState));
  await page.getByRole('button', { name: /Plum/ }).click();
  await page.waitForTimeout(150);
  check('Plum theme switches back to dark composition', (await page.evaluate(() => document.documentElement.dataset.themeId)) === 'plum' && (await page.evaluate(() => document.documentElement.dataset.theme)) === 'dark');
  await page.getByRole('button', { name: /^Midnight/ }).click();
  await page.waitForTimeout(150);
  check('Midnight theme restores the default identity', (await page.evaluate(() => document.documentElement.dataset.themeId)) === 'dark' && (await page.evaluate(() => document.documentElement.dataset.theme)) === 'dark');
  // Dark theme defaults to the 76px rail; sidebar can expand and collapse again
  check('dark theme defaults to collapsed rail', await page.locator('.app-shell.is-collapsed').count() === 1);
  await page.getByRole('button', { name: 'Expand sidebar' }).click();
  await page.waitForTimeout(120);
  check('sidebar expand restores labels', await page.locator('.app-shell.is-collapsed').count() === 0);
  await page.getByRole('button', { name: 'Collapse sidebar' }).click();
  await page.waitForTimeout(120);
  check('sidebar collapse toggles back to rail', await page.locator('.app-shell.is-collapsed').count() === 1);
  await page.reload({ waitUntil: 'load' });
  await page.waitForTimeout(250);
  check('collapsed sidebar preference persists after reload', await page.locator('.app-shell.is-collapsed').count() === 1);
  await page.getByRole('button', { name: 'Expand sidebar' }).click();
  await context.close();
}

/* ============================ 2. Date ranges ============================== */
{
  const { context, page } = await openPage(browser, { theme: 'light' });
  const stat = async () => (await page.locator('.stat-strip .stat-value').first().innerText()).trim();
  check('full window requests total is 93,630', (await stat()) === '93,630', await stat());
  await page.locator('.range-btn').click();
  await page.getByRole('button', { name: /Last 3 days/ }).click();
  await page.waitForTimeout(150);
  check('last 3 days recomputes totals to 40,740', (await stat()) === '40,740', await stat());
  check('range label updates to Dec 11 – 13', (await page.locator('.range-btn-label').innerText()).includes('Dec 11 – 13'));
  await page.locator('.range-btn').click();
  await page.getByRole('button', { name: /Peak day/ }).click();
  await page.waitForTimeout(150);
  check('peak day recomputes totals to 37,480', (await stat()) === '37,480', await stat());
  await page.locator('.range-btn').click();
  await page.getByRole('button', { name: /First 3 days/ }).click();
  await page.waitForTimeout(150);
  check('first 3 days has 0 errors', (await page.locator('.stat-strip .stat-value').nth(1).innerText()).trim() === '0');
  await page.reload({ waitUntil: 'load' });
  await page.waitForTimeout(250);
  check('selected range persists after reload', (await page.locator('.range-btn-label').innerText()).includes('Dec 7 – 9'), await page.locator('.range-btn-label').innerText());
  // custom selects
  await page.locator('.range-btn').click();
  await page.getByLabel('Range start day').selectOption('2026-12-09');
  await page.getByLabel('Range end day').selectOption('2026-12-10');
  await page.waitForTimeout(150);
  check('custom range Dec 9 – 10 totals 43,620', (await stat()) === '43,620', await stat());
  await page.getByRole('button', { name: /Full window/ }).click();
  await page.waitForTimeout(150);
  check('full window preset restores 93,630', (await stat()) === '93,630');
  await context.close();
}

/* ============================ 3. Project drill-down ======================= */
{
  const { context, page } = await openPage(browser, { theme: 'light' });
  await page.locator('.ov-projects-table a.project-cell-link').first().click();
  await page.waitForFunction(() => location.hash.startsWith('#/projects/portfolio'));
  await page.waitForTimeout(200);
  check('project drill-down opens Portfolio detail', (await page.locator('.pd-title').innerText()) === 'Portfolio');
  check('topology graph renders nodes', (await page.locator('.topo-node').count()) === 6);
  await page.locator('.topo-node', { hasText: 'Portfolio API' }).click();
  await page.waitForTimeout(180);
  check('selecting a topology node opens the node inspector', (await page.locator('.node-inspector').innerText()).includes('Portfolio API'));
  check('node inspector lists verified bindings', (await page.locator('.node-inspector').innerText()).includes('CACHE') && (await page.locator('.node-inspector').innerText()).includes('2 of 2 met'));
  await page.getByRole('button', { name: 'Close node inspector' }).click();
  await page.waitForTimeout(150);
  check('closing node inspector restores project inspector', (await page.locator('.pd-inspector').innerText()).includes('Inspector'));
  await page.getByRole('button', { name: 'List', exact: true }).click();
  await page.waitForTimeout(100);
  check('topology list alternative renders', (await page.locator('.topo-list-item').count()) === 6);
  await page.getByRole('button', { name: 'Graph', exact: true }).click();
  // tabs
  await page.getByRole('tab', { name: 'Deployments' }).click();
  await page.waitForTimeout(150);
  check('deployments tab lists 6 production deployments', (await page.locator('.deploy-table tbody tr').count()) === 6);
  await page.locator('.pd-dep-search input').fill('shareable');
  await page.waitForTimeout(120);
  check('deployment filter narrows rows', (await page.locator('.deploy-table tbody tr').count()) === 1);
  await page.locator('.pd-dep-search input').fill('');
  await page.getByRole('tab', { name: 'Bindings' }).click();
  await page.waitForTimeout(150);
  check('bindings tab lists 9 verified bindings', (await page.locator('.bindings-table tbody tr').count()) === 9);
  await page.getByRole('tab', { name: 'Logs' }).click();
  await page.waitForTimeout(150);
  check('logs tab shows a redacted log excerpt', (await page.locator('.log-card').count()) === 1 && (await page.locator('.log-card .codeblock').innerText()).includes('renderShareCard'));
  await page.getByRole('button', { name: 'Copy sanitized' }).click();
  await page.waitForTimeout(150);
  check('copy sanitized log shows toast', (await page.locator('.toast').last().innerText()).includes('Sanitized log copied'));
  // env filter
  await page.getByRole('tab', { name: 'Summary' }).click();
  await page.waitForTimeout(100);
  await page.locator('.pd-env-menu button').click();
  await page.getByRole('option', { name: 'Preview' }).click();
  await page.waitForTimeout(180);
  check('preview env filter shows honest preview state', (await page.locator('.pd-page').innerText()).includes('Preview view for Portfolio'));
  check('Portfolio preview has no preview Workers and says so', (await page.locator('.pd-topo-card').innerText()).includes('No Preview request path'));
  await page.goto(BASE + '/#/projects/peek?env=preview', { waitUntil: 'load' });
  await page.waitForTimeout(250);
  check('Peek preview shows the preview Worker node + inferred note', (await page.locator('.pd-topo-card').innerText()).includes('peek-petal-preview') && (await page.locator('.pd-topo-card').innerText()).includes('Preview Worker'));
  await page.goto(BASE + '/#/projects/portfolio?env=preview', { waitUntil: 'load' });
  await page.waitForTimeout(200);
  await page.locator('.pd-env-menu button').click();
  await page.getByRole('option', { name: 'Production' }).click();
  await page.waitForTimeout(150);
  // FlagMaster preview has no preview data → empty state
  await page.goto(BASE + '/#/projects/flagmaster?env=preview', { waitUntil: 'load' });
  await page.waitForTimeout(250);
  check('preview filter with no preview resources shows empty topology state', (await page.locator('.pd-topo-card').innerText()).includes('No Preview request path'));
  // Logs unavailable for project without errors
  await page.goto(BASE + '/#/projects/flagmaster?tab=logs', { waitUntil: 'load' });
  await page.waitForTimeout(250);
  check('logs tab shows honest zero state for FlagMaster', (await page.locator('.pd-logs').innerText()).includes('No log excerpts for this project yet'));
  await context.close();
}

/* ============================ 4. Search palette =========================== */
{
  const { context, page } = await openPage(browser, { theme: 'dark' });
  await page.keyboard.press('Control+k');
  await page.waitForTimeout(200);
  check('Ctrl+K opens the command palette', await page.locator('.palette').isVisible());
  await page.locator('.palette-input').fill('peek');
  await page.waitForTimeout(120);
  const groups = await page.locator('.palette-group').allInnerTexts();
  check('palette finds Peek project, resources and incidents', groups.join(',').toLowerCase().includes('projects') && groups.join(',').toLowerCase().includes('resources') && groups.join(',').toLowerCase().includes('incidents'), groups.join(','));
  await page.locator('.palette-input').fill('portfolio');
  await page.waitForTimeout(100);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(200);
  check('palette Enter navigates to the first match', (await page.evaluate(() => location.hash)).startsWith('#/projects/portfolio'), await page.evaluate(() => location.hash));
  await page.keyboard.press('Control+k');
  await page.waitForTimeout(150);
  await page.locator('.palette-input').fill('peek-petal-kv');
  await page.waitForTimeout(120);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(250);
  check('palette selects a resource into the inspector', (await page.evaluate(() => decodeURIComponent(location.hash))).includes('#/resources?sel=kv:peek-petal-kv'));
  check('resources inspector shows peek-petal-kv', (await page.locator('.res-insp-name').innerText()) === 'peek-petal-kv');
  await page.keyboard.press('Control+k');
  await page.waitForTimeout(150);
  await page.locator('.palette-input').fill('zzzzzz');
  await page.waitForTimeout(100);
  check('palette empty state appears', (await page.locator('.palette-empty').innerText()).includes('No matches'));
  await page.keyboard.press('Escape');
  await page.waitForTimeout(150);
  check('Escape closes the palette', (await page.locator('.palette').count()) === 0);
  // notifications
  await page.getByRole('button', { name: /Needs attention/ }).click();
  await page.waitForTimeout(150);
  check('notification inbox lists 3 deduped alerts', (await page.locator('.notif-item').count()) === 3);
  await page.locator('.notif-item').first().click();
  await page.waitForTimeout(200);
  check('alert links directly to incident detail', (await page.evaluate(() => location.hash)).includes('/incidents?id=inc-portfolio-exception'));
  await context.close();
}

/* ============================ 5. Resources ================================ */
{
  const { context, page } = await openPage(browser, { theme: 'light', hash: '#/resources' });
  check('resources page lists 27 resources in 5 groups', (await page.locator('.res-row').count()) === 27 && (await page.locator('.res-group').count()) === 5);
  await page.locator('.type-pill', { hasText: 'KV' }).click();
  await page.waitForTimeout(120);
  check('type filter KV narrows to 7 rows', (await page.locator('.res-row').count()) === 7);
  await page.locator('.res-search input').fill('petal');
  await page.waitForTimeout(120);
  check('resource search matches peek-petal-kv', (await page.locator('.res-row').count()) === 1 && (await page.locator('.res-name').innerText()) === 'peek-petal-kv');
  await page.locator('.res-row').click();
  await page.waitForTimeout(150);
  check('inspector switches to peek-petal-kv with 8,130 ops', (await page.locator('.res-insp-name').innerText()) === 'peek-petal-kv' && (await page.locator('.res-inspector').innerText()).includes('8,130 ops'));
  await page.getByRole('button', { name: 'Favorite', exact: true }).click();
  await page.waitForTimeout(120);
  check('favorite toggle updates button state', (await page.getByRole('button', { name: 'Favorited' }).count()) === 1);
  await page.locator('.res-note-input').fill('Cache namespace for the Petal previews — review TTL.');
  await page.waitForTimeout(100);
  await page.reload({ waitUntil: 'load' });
  await page.waitForTimeout(300);
  check('favorites and notes persist after reload', (await page.locator('.res-inspector').innerText()).includes('Favorited') && (await page.locator('.res-note-input').inputValue()).includes('Cache namespace'));
  // clear search/type then favorites-only
  await page.locator('.res-search input').fill('');
  await page.locator('.type-pill', { hasText: 'All' }).click();
  await page.waitForTimeout(120);
  await page.locator('.pill-toggle', { hasText: 'Favorites only' }).click();
  await page.waitForTimeout(120);
  check('favorites-only filter shows 1 row', (await page.locator('.res-row').count()) === 1);
  await page.locator('.pill-toggle', { hasText: 'Favorites only' }).click();
  // env filter
  await page.locator('.res-toolbar-row-2 .menu-select-btn').first().click();
  await page.getByRole('option', { name: 'Preview' }).click();
  await page.waitForTimeout(120);
  check('preview env filter shows 2 preview resources', (await page.locator('.res-row').count()) === 2, String(await page.locator('.res-row').count()));
  await page.locator('.res-toolbar-row-2 .menu-select-btn').first().click();
  await page.getByRole('option', { name: 'All environments' }).click();
  // sort
  await page.locator('.res-toolbar-row-2 .menu-select-btn').nth(1).click();
  await page.getByRole('option', { name: 'Most active' }).click();
  await page.waitForTimeout(120);
  check('activity sort puts Peek first', (await page.locator('.res-group-name').first().innerText()) === 'Peek');
  // saved views
  await page.getByRole('button', { name: 'Saved views' }).click();
  await page.locator('#saved-view-name').fill('Peek KV');
  await page.locator('.saved-form').getByRole('button', { name: 'Save' }).click();
  await page.waitForTimeout(150);
  await page.getByRole('button', { name: 'Saved views' }).click();
  check('saved view appears in the list', (await page.locator('.saved-name').first().innerText()) === 'Peek KV');
  await page.keyboard.press('Escape');
  await page.reload({ waitUntil: 'load' });
  await page.waitForTimeout(250);
  await page.getByRole('button', { name: /Saved views/ }).click();
  await page.locator('.saved-apply').first().click();
  await page.waitForTimeout(150);
  check('applying saved view restores filters (Most active)', (await page.locator('.res-toolbar-row-2 .menu-value').nth(1).innerText()).includes('Most active'));
  // unmapped + zero activity retire warning
  await page.goto(BASE + '/#/resources?group=unmapped&sel=kv%3Alegacy-notes-cache', { waitUntil: 'load' });
  await page.waitForTimeout(300);
  check('unmapped filter shows the 2 preserved resources', (await page.locator('.res-row').count()) === 2);
  const insp = await page.locator('.res-inspector').innerText();
  check('zero-activity resource shows verified zero + retire warning', insp.includes('Verified zero') && insp.includes('does not prove this resource is safe to retire'));
  // group collapse
  await page.goto(BASE + '/#/resources', { waitUntil: 'load' });
  await page.waitForTimeout(250);
  const rowsBefore = await page.locator('.res-row').count();
  const firstGroupRows = await page.locator('.res-group').first().locator('.res-row').count();
  await page.locator('.res-group-head').first().click();
  await page.waitForTimeout(120);
  check('collapsing a group hides its rows', (await page.locator('.res-row').count()) === rowsBefore - firstGroupRows && (await page.locator('.res-group-head').first().getAttribute('aria-expanded')) === 'false', `${rowsBefore} -> ${await page.locator('.res-row').count()} (${firstGroupRows})`);
  await page.locator('.res-group-head').first().click();
  await context.close();
}

/* ============================ 6. Usage ==================================== */
{
  const { context, page } = await openPage(browser, { theme: 'light', hash: '#/usage' });
  check('usage page lists 8 Cloudflare meters', (await page.locator('.usage-row').count()) === 8);
  check('workers requests selected by default with 16.1% used', (await page.locator('.usage-row.is-selected').innerText()).includes('16.1% used'));
  await page.locator('.usage-row', { hasText: 'KV writes' }).click();
  await page.waitForTimeout(150);
  const detail = await page.locator('.usage-side-detail').innerText();
  check('selecting KV writes shows 820 / 1,000 · 82% used · warning', detail.includes('820 / 1,000') && detail.includes('82% used') && detail.includes('Warning'), detail.slice(0, 160));
  check('selected meter detail lists unit, period, reset and source', detail.includes('operations') && detail.includes('Daily · resets 00:00 UTC') && detail.includes('Dec 14, 05:30 IST') && detail.includes('Demo snapshot k rows'));
  check('verified zero state for KV deletes', (await page.locator('.usage-row', { hasText: 'KV deletes' }).innerText()).includes('Verified zero'));
  check('upcoming resets groups meters by reset timestamp', (await page.locator('.reset-group').count()) === 2 && (await page.locator('.reset-group').first().innerText()).includes('Mon, Dec 14'));
  check('optional providers all disconnected (5 providers)', (await page.locator('.ext-item').count()) === 5 && (await page.locator('.ext-item').allInnerTexts()).every((t) => t.includes('Not connected')));
  check('GitHub compute, artifacts and caches are separate meters', (await page.locator('.ext-subrow').count()) === 3 && (await page.locator('.ext-sublist').innerText()).includes('Actions compute minutes') && (await page.locator('.ext-sublist').innerText()).includes('Artifacts storage'));
  await context.close();
}

/* ============================ 7. Incidents ================================ */
{
  const { context, page } = await openPage(browser, { theme: 'light', hash: '#/incidents' });
  check('incident inbox lists 3 incidents', (await page.locator('.inc-card').count()) === 3);
  await page.locator('.inc-tabs').getByRole('tab', { name: /Open/ }).click();
  await page.waitForTimeout(200);
  check('Open tab shows 2 incidents', (await page.locator('.inc-card').count()) === 2);
  await page.locator('.inc-tabs').getByRole('tab', { name: /Resolved/ }).click();
  await page.waitForTimeout(200);
  check('Resolved tab shows 1 incident and selects it', (await page.locator('.inc-card').count()) === 1 && (await page.locator('.inc-detail-title').innerText()) === 'Peek render timeouts');
  check('resolved incident shows log excerpt', (await page.locator('.inc-log').innerText()).includes('capturePage'));
  await page.locator('.inc-tabs').getByRole('tab', { name: /All/ }).click();
  await page.waitForTimeout(200);
  await page.locator('.inc-search input').fill('kv');
  await page.waitForTimeout(150);
  check('incident search narrows to the KV warning', (await page.locator('.inc-card').count()) === 1);
  await page.locator('.inc-card').first().click();
  await page.waitForTimeout(200);
  check('usage incident shows honest unavailable log state', (await page.locator('.inc-unavailable-log').innerText()).includes('Log excerpt unavailable'));
  check('usage incident stats show 820 / 1,000 usage', (await page.locator('.inc-stats').innerText()).includes('820') && (await page.locator('.inc-stats').innerText()).includes('1,000'));
  await page.locator('.inc-search input').fill('portfolio');
  await page.waitForTimeout(150);
  await page.locator('.inc-card').first().click();
  await page.waitForTimeout(150);
  // checklist
  await page.locator('.check-row').first().click();
  await page.waitForTimeout(100);
  // acknowledgment
  await page.getByRole('button', { name: 'Acknowledge locally' }).click();
  await page.waitForTimeout(150);
  check('local acknowledgment shows badge + pressed button', (await page.locator('.inc-detail').innerText()).includes('Acknowledged locally') && (await page.locator('.inc-detail-head').innerText()).includes('Ack’d locally'));
  await page.reload({ waitUntil: 'load' });
  await page.waitForTimeout(300);
  const incAfter = await page.locator('.inc-detail').innerText();
  check('checklist and local ack persist after reload', incAfter.includes('Acknowledged locally') && (await page.locator('.check-row.is-done').count()) === 1);
  check('status remains Ongoing (provider status separate from local ack)', (await page.locator('.inc-detail-head').innerText()).includes('Ongoing'));
  // project cross link from incident
  await page.getByRole('button', { name: 'Open logs in project' }).click();
  await page.waitForTimeout(250);
  check('Open logs in project navigates to project Logs tab', (await page.evaluate(() => location.hash)).includes('/projects/portfolio?tab=logs') && (await page.locator('.log-card').count()) === 1);
  await context.close();
}

/* ============================ 8. Import / export ========================== */
let exportedText = '';
{
  const { context, page } = await openPage(browser, { theme: 'light' });
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export', exact: true }).click()]);
  const p = await download.path();
  exportedText = fs.readFileSync(p, 'utf8');
  check('export downloads pulse-snapshot-2026-12-13.json', download.suggestedFilename() === 'pulse-snapshot-2026-12-13.json', download.suggestedFilename());
  const parsed = JSON.parse(exportedText);
  check('exported JSON has the Pulse snapshot shape', ['start', 'end', 'scripts', 'build', 'w', 'k', 'errors'].every((k) => k in parsed) && parsed.w.length === 105 && parsed.k.length === 28);
  await context.close();
}
{
  const { context, page } = await openPage(browser, { theme: 'light', hash: '#/connections' });
  // invalid import first
  const invalid = JSON.parse(exportedText);
  invalid.w[3].sum.requests = -10;
  invalid.start = 'yesterday';
  await page.setInputFiles('#snapshot-file-input', { name: 'broken-snapshot.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(invalid)) });
  await page.waitForTimeout(350);
  const errText = await page.locator('.conn-import-error').innerText();
  check('invalid import is rejected with path-addressed reasons', errText.includes('not a valid Pulse snapshot') && errText.includes('start') && errText.includes('w[3].sum.requests'), errText.slice(0, 180));
  check('rejected import keeps the previous demo dataset', (await page.locator('.conn-page .data-source-chip').first().innerText()).includes('Demo data'));
  // invalid JSON syntax
  await page.setInputFiles('#snapshot-file-input', { name: 'not-json.json', mimeType: 'application/json', buffer: Buffer.from('{not json') });
  await page.waitForTimeout(300);
  check('non-JSON file is rejected without losing state', (await page.locator('.conn-import-error').innerText()).includes('not valid JSON'));
  // valid round-trip import
  await page.setInputFiles('#snapshot-file-input', { name: 'pulse-roundtrip.json', mimeType: 'application/json', buffer: Buffer.from(exportedText) });
  await page.waitForTimeout(450);
  check('valid import switches data source to Imported snapshot', (await page.locator('.conn-page .data-source-chip').first().innerText()).includes('Imported snapshot'));
  check('import error panel is cleared after success', (await page.locator('.conn-import-error').count()) === 0);
  check('imported file name + saved-in-browser note shown', (await page.locator('#data-source').innerText()).includes('pulse-roundtrip.json') && (await page.locator('#data-source').innerText()).includes('saved in this browser'));
  // overview reflects imported mode
  await page.goto(BASE + '/#/', { waitUntil: 'load' });
  await page.waitForTimeout(350);
  check('imported overview keeps the same totals (93,630)', (await page.locator('.stat-strip .stat-value').first().innerText()).trim() === '93,630');
  check('imported overview labels the source and saved state', (await page.locator('.ov-source-line').innerText()).includes('Imported snapshot') && (await page.locator('.ov-source-line').innerText()).includes('Saved locally'));
  // usage
  await page.goto(BASE + '/#/usage', { waitUntil: 'load' });
  await page.waitForTimeout(300);
  check('imported usage shows limits unavailable + verified zero', (await page.locator('.usage-row', { hasText: 'KV writes' }).innerText()).includes('Limit unavailable') && (await page.locator('.usage-row', { hasText: 'KV deletes' }).innerText()).includes('Verified zero') && (await page.locator('.usage-row', { hasText: 'D1 storage' }).innerText()).includes('Not in snapshot'));
  check('imported usage snapshot notice present', (await page.locator('.usage-page .notice').first().innerText()).includes('Limits aren’t included in snapshot imports'));
  await page.locator('.usage-row', { hasText: 'Builds' }).click();
  await page.waitForTimeout(150);
  check('imported builds shows status-only, no invented minutes', (await page.locator('.usage-side-detail').innerText()).includes('Limit not reached') && (await page.locator('.usage-side-detail').innerText()).includes('Status flag only'));
  // projects
  await page.goto(BASE + '/#/projects/portfolio', { waitUntil: 'load' });
  await page.waitForTimeout(300);
  const pdText = await page.locator('.pd-page').innerText();
  check('imported project shows inferred topology + snapshot notice', pdText.includes('Inferred from snapshot names') && pdText.includes('Recent deployments') && pdText.includes('No deployments in this source'));
  await page.getByRole('tab', { name: 'Bindings' }).click();
  await page.waitForTimeout(150);
  check('imported bindings tab shows honest empty state', (await page.locator('.pd-page').innerText()).includes('Bindings aren’t included in snapshot imports'));
  // resources
  await page.goto(BASE + '/#/resources', { waitUntil: 'load' });
  await page.waitForTimeout(300);
  check('imported resources lists only named Workers + snapshot notice', (await page.locator('.res-row').count()) === 15 && (await page.locator('.res-page .notice').innerText()).includes('account-level totals'));
  // incidents: derived from errors array
  await page.goto(BASE + '/#/incidents', { waitUntil: 'load' });
  await page.waitForTimeout(300);
  check('imported incidents are derived from snapshot errors (5 entries)', (await page.locator('.inc-card').count()) === 5);
  check('derived incident shows source note + timeline unavailable', (await page.locator('.inc-detail').innerText()).includes('Derived from snapshot errors') && (await page.locator('.inc-detail').innerText()).includes('Timeline unavailable'));
  // reload keeps the imported snapshot (persisted in this browser)
  await page.reload({ waitUntil: 'load' });
  await page.waitForTimeout(350);
  check('reload keeps the imported incidents (snapshot persisted)', (await page.locator('.inc-card').count()) === 5, 'cards=' + (await page.locator('.inc-card').count()));
  await page.goto(BASE + '/#/connections', { waitUntil: 'load' });
  await page.waitForTimeout(250);
  check('reload keeps the imported snapshot as the data source', (await page.locator('.conn-page .data-source-chip').first().innerText()).includes('Imported snapshot'));
  check('persisted snapshot is stored under pulse.v1.snapshot', (await page.evaluate(() => { try { return JSON.parse(localStorage.getItem('pulse.v1.snapshot') || 'null')?.v === 1; } catch { return false; } })) === true);
  // reset to demo through confirmation removes the saved snapshot
  await page.getByRole('button', { name: 'Reset to demo' }).click();
  await page.waitForTimeout(150);
  await page.locator('.modal-panel').getByRole('button', { name: 'Reset to demo' }).click();
  await page.waitForTimeout(250);
  check('reset to demo (confirmed) restores demo data', (await page.locator('.conn-page .data-source-chip').first().innerText()).includes('Demo data'));
  check('reset to demo removes the saved snapshot', (await page.evaluate(() => localStorage.getItem('pulse.v1.snapshot'))) === null);
  await page.reload({ waitUntil: 'load' });
  await page.waitForTimeout(300);
  check('demo stays active after reload following reset', (await page.locator('.conn-page .data-source-chip').first().innerText()).includes('Demo data'));
  // re-import, then reset all local data: returns to demo and clears the saved snapshot
  await page.setInputFiles('#snapshot-file-input', { name: 'pulse-roundtrip.json', mimeType: 'application/json', buffer: Buffer.from(exportedText) });
  await page.waitForTimeout(400);
  check('re-import before local data reset succeeded', (await page.locator('.conn-page .data-source-chip').first().innerText()).includes('Imported snapshot'));
  await page.getByRole('button', { name: 'Reset all local data' }).click();
  await page.waitForTimeout(150);
  await page.locator('.modal-panel').getByRole('button', { name: 'Reset local data' }).click();
  await page.waitForTimeout(300);
  check('reset all local data restores demo and clears the saved snapshot', (await page.locator('.conn-page .data-source-chip').first().innerText()).includes('Demo data') && (await page.evaluate(() => localStorage.getItem('pulse.v1.snapshot'))) === null);
  await page.reload({ waitUntil: 'load' });
  await page.waitForTimeout(350);
  check('reload after clearing local data stays on demo with no saved snapshot', (await page.locator('.conn-page .data-source-chip').first().innerText()).includes('Demo data') && (await page.evaluate(() => localStorage.getItem('pulse.v1.snapshot'))) === null);
  // billing + coverage + adapter probe
  const covText = await page.locator('#coverage').innerText();
  check('coverage lists covered / simulated / missing separately', covText.includes('Covered') && covText.includes('Simulated') && covText.includes('Missing'));
  check('billing permission gap is shown', covText.includes('Missing billing permission'));
  await page.getByRole('button', { name: 'Check local adapter' }).click();
  await page.waitForTimeout(600);
  check('adapter probe reports no adapter honestly', (await page.locator('.live-probe-result').innerText()).includes('Adapter not available'));
  await context.close();
}

/* ============================ 9. Empty snapshot =========================== */
{
  const empty = {
    start: '2026-12-07T00:00:00.000Z',
    end: '2026-12-13T23:59:59.999Z',
    scripts: ['portfolio-web'],
    build: { has_reached_build_minutes_limit: true },
    w: [
      { dimensions: { date: '2026-12-07', scriptName: 'portfolio-web' }, sum: { requests: 120, errors: 0 } },
      { dimensions: { date: '2026-12-08', scriptName: 'portfolio-web' }, sum: { requests: 0, errors: 0 } },
    ],
    k: [],
    errors: [],
  };
  const { context, page } = await openPage(browser, { theme: 'light', hash: '#/connections' });
  await page.setInputFiles('#snapshot-file-input', { name: 'quiet-week.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(empty)) });
  await page.waitForTimeout(400);
  await page.goto(BASE + '/#/incidents', { waitUntil: 'load' });
  await page.waitForTimeout(300);
  check('empty errors array shows verified-zero incident empty state', (await page.locator('.inc-page').innerText()).includes('No incidents in this dataset') && (await page.locator('.inc-detail-empty').innerText()).includes('No incident selected'));
  await page.goto(BASE + '/#/usage', { waitUntil: 'load' });
  await page.waitForTimeout(300);
  check('build limit reached + partial coverage shown in imported usage', (await page.locator('.usage-row', { hasText: 'Builds' }).innerText()).includes('Build minutes limit reached') && (await page.locator('.usage-row', { hasText: 'Workers requests' }).innerText()).includes('Partial · 2 of 7 days'));
  await page.goto(BASE + '/#/', { waitUntil: 'load' });
  await page.waitForTimeout(300);
  check('empty snapshot overview renders alert for limit reached', (await page.locator('.ov-callout').innerText()).includes('Build minutes limit reached'), await page.locator('.ov-callout').innerText());
  await context.close();
}

/* ============================ 10. Stale snapshot ========================== */
{
  const stale = JSON.parse(exportedText);
  stale.start = '2026-11-01T00:00:00.000Z';
  stale.end = '2026-11-07T23:59:59.999Z';
  stale.w = stale.w.map((r) => ({ ...r, dimensions: { ...r.dimensions, date: '2026-11-' + String(Number(r.dimensions.date.slice(8, 10)) + 1).padStart(2, '0') } }));
  stale.k = stale.k.map((r) => ({ ...r, dimensions: { ...r.dimensions, date: '2026-11-' + String(Number(r.dimensions.date.slice(8, 10)) + 1).padStart(2, '0') } }));
  const { context, page } = await openPage(browser, { theme: 'light', hash: '#/connections' });
  await page.setInputFiles('#snapshot-file-input', { name: 'old-snapshot.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(stale)) });
  await page.waitForTimeout(400);
  await page.goto(BASE + '/#/usage', { waitUntil: 'load' });
  await page.waitForTimeout(300);
  check('stale snapshot shows Stale notice on usage', (await page.locator('.usage-page').innerText()).includes('Stale data'));
  await context.close();
}

/* ============================ 11. Mobile navigation ======================= */
{
  const { context, page } = await openPage(browser, { theme: 'light', width: 390, height: 844, mobile: true, hash: '#/' });
  check('mobile shows bottom nav with 4 tabs and hides desktop sidebar', (await page.locator('.mobile-nav .mobile-tab').count()) === 4 && (await page.locator('.sidebar').count()) === 0);
  const overflowMobile = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  check('mobile overview has no horizontal overflow', overflowMobile <= 0, String(overflowMobile));
  await page.locator('.mobile-tab', { hasText: 'Usage' }).click();
  await page.waitForTimeout(250);
  check('bottom nav navigates to mobile Usage', (await page.evaluate(() => location.hash)) === '#/usage' && (await page.locator('h1').innerText()) === 'Usage');
  await page.locator('.um-row', { hasText: 'KV writes' }).click();
  await page.waitForTimeout(250);
  check('tapping a mobile meter opens the detail sheet', (await page.locator('.meter-sheet').isVisible()) && (await page.locator('.meter-sheet').innerText()).includes('820 / 1,000'));
  await page.getByRole('button', { name: 'Close meter details' }).click();
  await page.waitForTimeout(200);
  // menu sheet → Resources
  await page.getByRole('button', { name: 'Menu and settings' }).click();
  await page.waitForTimeout(200);
  check('gear opens the mobile menu sheet with theme + links', /resources/i.test(await page.locator('.more-sheet').innerText()) && /appearance/i.test(await page.locator('.more-sheet').innerText()));
  await page.locator('.more-sheet').getByRole('link', { name: /Resources/ }).click();
  await page.waitForTimeout(300);
  check('menu sheet navigates to Resources', (await page.evaluate(() => location.hash)).startsWith('#/resources'));
  const overflowRes = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  check('mobile resources has no horizontal overflow', overflowRes <= 0, String(overflowRes));
  await page.locator('.res-row').first().click();
  await page.waitForTimeout(250);
  check('tapping a resource opens the full detail sheet', await page.locator('.resource-sheet .res-inspector').isVisible());
  await page.getByRole('button', { name: 'Close resource details' }).click();
  await page.waitForTimeout(200);
  await page.getByRole('tab', { name: /Projects/ }).count().catch(() => 0);
  await page.locator('.mobile-tab', { hasText: 'Projects' }).click();
  await page.waitForTimeout(250);
  check('bottom nav Projects tab opens project index', (await page.locator('.project-index-card').count()) >= 4);
  await page.locator('.project-index-card').first().click();
  await page.waitForTimeout(300);
  check('mobile project detail shows back button + tabs', (await page.locator('.mobile-back').isVisible()) && (await page.locator('.pd-tab').count()) === 4);
  const overflowPd = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  check('mobile project detail has no horizontal overflow', overflowPd <= 0, String(overflowPd));
  await page.locator('.mobile-back').click();
  await page.waitForTimeout(200);
  check('mobile back returns to Projects', (await page.evaluate(() => location.hash)) === '#/projects');
  await page.locator('.mobile-tab', { hasText: 'Incidents' }).click();
  await page.waitForTimeout(250);
  await page.locator('.inc-card').first().click();
  await page.waitForTimeout(250);
  check('mobile incident opens detail sheet', await page.locator('.incident-sheet .inc-detail').isVisible());
  await page.getByRole('button', { name: 'Close incident details' }).click();
  await page.locator('.mobile-bell').click();
  await page.waitForTimeout(200);
  check('mobile bell opens notifications panel', await page.locator('.mobile-notif-panel').isVisible());
  await page.keyboard.press('Escape');
  await context.close();
}

/* ============================ 12. Responsive overflow ===================== */
for (const vp of [{ w: 1536, h: 1024 }, { w: 1024, h: 768 }, { w: 768, h: 1024 }]) {
  const { context, page } = await openPage(browser, { theme: 'light', width: vp.w, height: vp.h });
  for (const hash of ['#/', '#/projects', '#/projects/portfolio', '#/resources', '#/usage', '#/incidents', '#/connections']) {
    await page.goto(BASE + '/' + hash, { waitUntil: 'load' });
    await page.waitForTimeout(220);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    check(`no horizontal overflow at ${vp.w}x${vp.h} on ${hash}`, overflow <= 1, String(overflow));
  }
  await context.close();
}
// dark theme inner screens
{
  const { context, page } = await openPage(browser, { theme: 'dark' });
  for (const hash of ['#/projects/porpoise', '#/projects/portfolio', '#/resources', '#/usage', '#/incidents', '#/connections']) {
    await page.goto(BASE + '/' + hash, { waitUntil: 'load' });
    await page.waitForTimeout(220);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    check(`dark theme renders ${hash} without overflow`, overflow <= 1, String(overflow));
  }
  await page.goto(BASE + '/#/does-not-exist', { waitUntil: 'load' });
  await page.waitForTimeout(200);
  check('unknown route shows 404 page', (await page.locator('.empty-title').innerText()).includes('Page not found'));
  await context.close();
}

/* ====================== 13. Guide, Help & feedback ======================== */
{
  const { context, page } = await openPage(browser, { theme: 'dark', tour: true, width: 390, height: 844, mobile: true, hash: '#/' });
  await page.waitForTimeout(250);
  check('first launch shows the welcome guide', await page.locator('.tour-panel').isVisible());
  check('welcome guide starts at step 1 of 5', /step 1 of 5/i.test(await page.locator('.tour-step-label').innerText()));
  for (let i = 0; i < 4; i += 1) {
    await page.locator('.tour-actions .btn-primary').click();
    await page.waitForTimeout(160);
  }
  check('welcome guide advances to the final step', /step 5 of 5/i.test(await page.locator('.tour-step-label').innerText()));
  await page.locator('.tour-actions .btn-primary').click();
  await page.waitForTimeout(250);
  check('finishing the guide closes it', (await page.locator('.tour-panel').count()) === 0);
  check('onboarding completion is stored', (await page.evaluate(() => localStorage.getItem('pulse.v1.onboarded'))) === 'true');
  await page.reload({ waitUntil: 'load' });
  await page.waitForTimeout(350);
  check('welcome guide does not reappear after reload', (await page.locator('.tour-panel').count()) === 0);

  check('mobile overview shows its needs-attention list', (await page.locator('.ov-m-attention .ov-m-alert').count()) >= 1);
  check('mobile overview project table is compact (no deploy column visible)', !(await page.locator('.ov-projects-table thead').isVisible()));

  await page.goto(BASE + '/#/resources', { waitUntil: 'load' });
  await page.waitForTimeout(320);
  check('mobile resources hides advanced filters by default', !(await page.locator('#res-advanced-filters').isVisible()));
  await page.locator('.res-filter-toggle').click();
  await page.waitForTimeout(220);
  check('mobile resources filter button reveals advanced filters', await page.locator('#res-advanced-filters').isVisible());

  await page.getByRole('button', { name: 'Menu and settings' }).click();
  await page.waitForTimeout(260);
  const sheetText = await page.locator('.more-sheet').innerText();
  check('menu sheet includes Help & guide and feedback toggles', sheetText.includes('Help & guide') && sheetText.includes('Sound') && sheetText.includes('Touch feedback'));
  check('menu sheet shows the compact theme picker with 9 choices', (await page.locator('.more-sheet .theme-picker.is-compact .theme-swatch-btn').count()) === 9);
  await page.locator('.more-sheet .sheet-switch', { hasText: 'Sound' }).click();
  await page.waitForTimeout(180);
  const fb = await page.evaluate(() => JSON.parse(localStorage.getItem('pulse.v1.feedback') || '{}'));
  check('sound switch persists the feedback preference', fb.sound === true);

  await page.locator('.more-sheet').getByRole('link', { name: /Help & guide/ }).click();
  await page.waitForTimeout(380);
  check('menu sheet navigates to Help & guide', (await page.evaluate(() => location.hash)) === '#/help' && (await page.locator('h1').innerText()) === 'Help & guide');
  check('help page shows four quick-start steps', (await page.locator('.help-step').count()) === 4);
  check('help page explains how to bring your own data', (await page.locator('.help-page').innerText()).includes('Import snapshot'));
  await page.getByRole('button', { name: 'Replay welcome guide' }).click();
  await page.waitForTimeout(260);
  check('welcome guide can be replayed from Help', await page.locator('.tour-panel').isVisible());
  await page.locator('.tour-skip').click();
  await page.waitForTimeout(220);
  check('skipping the guide closes it', (await page.locator('.tour-panel').count()) === 0);
  await context.close();
}

/* ====================== 14. Desktop Help & feedback ======================= */
{
  const { context, page } = await openPage(browser, { theme: 'light', hash: '#/help' });
  check('help page renders on desktop with all sections', (await page.locator('.help-card').count()) >= 5);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  check('help page has no horizontal overflow', overflow <= 0, String(overflow));
  await page.goto(BASE + '/#/connections', { waitUntil: 'load' });
  await page.waitForTimeout(300);
  check('connections page includes sound and touch feedback switches', (await page.locator('#feedback [role="switch"]').count()) === 2);
  check('connections page links to Help & guide', (await page.locator('#help-card a[href="#/help"]').count()) === 1);
  await context.close();
}

/* ====================== 15. Sheets close by swiping down ================== */
{
  const { context, page } = await openPage(browser, { theme: 'light', width: 390, height: 844, mobile: true, hash: '#/' });
  await page.getByRole('button', { name: 'Menu and settings' }).click();
  await page.waitForTimeout(300);
  check('settings sheet opens for swipe test', await page.locator('.more-sheet').isVisible());
  const client = await context.newCDPSession(page);
  const dragDown = async (x, y, distances) => {
    await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    for (const d of distances) {
      await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y + d }] });
      await page.waitForTimeout(35);
    }
    await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  await dragDown(195, 420, [30, 70, 120, 170, 220]);
  await page.waitForTimeout(320);
  check('swiping the settings sheet down closes it', (await page.locator('.more-sheet').count()) === 0);
  // A short drag snaps back open instead of closing
  await page.getByRole('button', { name: 'Menu and settings' }).click();
  await page.waitForTimeout(300);
  await dragDown(195, 420, [8, 20, 32]);
  await page.waitForTimeout(320);
  check('short drag on settings sheet snaps back open', await page.locator('.more-sheet').isVisible());
  // Tapping outside still closes as before
  await page.locator('.modal-backdrop').click({ position: { x: 10, y: 10 } });
  await page.waitForTimeout(250);
  check('backdrop tap still closes the settings sheet', (await page.locator('.more-sheet').count()) === 0);
  // Mobile menu sheet theme switch changes palette on the fly
  await page.getByRole('button', { name: 'Menu and settings' }).click();
  await page.waitForTimeout(300);
  await page.locator('.more-sheet').getByRole('button', { name: /Forest theme/ }).click();
  await page.waitForTimeout(220);
  check('picking Forest from the phone menu applies the theme', (await page.evaluate(() => document.documentElement.dataset.themeId)) === 'forest');
  await context.close();
}

await browser.close();

const failed = results.filter((r) => !r.ok);
console.log('\n==== E2E SUMMARY ====');
console.log(`${results.length - failed.length}/${results.length} checks passed`);
if (failed.length) console.log('FAILED:\n' + failed.map((f) => ' - ' + f.name + (f.detail ? ' :: ' + f.detail : '')).join('\n'));
console.log('console errors captured:', consoleErrors.length, consoleErrors.slice(0, 5).join(' | '));
process.exit(failed.length || consoleErrors.length ? 1 : 0);
