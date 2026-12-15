import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

/**
 * Sync the web build into the native Android project.
 *
 * 1. Runs `cap sync android` to copy dist/ into android/app/src/main/assets/public.
 * 2. Vendors @capacitor/android/capacitor into android/capacitor-android so the
 *    Android project builds without node_modules (CI builders only receive the
 *    repository tree).
 * 3. Points :capacitor-android at the vendored copy in capacitor.settings.gradle.
 *
 * Run through `npm run android:sync` (which builds the web app first).
 */
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const capBin = path.join(root, 'node_modules', '@capacitor', 'cli', 'bin', 'capacitor');

if (!fs.existsSync(capBin)) {
  console.error('Capacitor CLI not found. Run npm install first.');
  process.exit(1);
}

const sync = spawnSync(process.execPath, [capBin, 'sync', 'android'], { cwd: root, stdio: 'inherit' });
if (sync.status !== 0) process.exit(sync.status ?? 1);

const pkgDir = path.join(root, 'node_modules', '@capacitor', 'android');
const src = path.join(pkgDir, 'capacitor');
const dest = path.join(root, 'android', 'capacitor-android');
fs.rmSync(dest, { recursive: true, force: true });
fs.cpSync(src, dest, { recursive: true });
const license = path.join(pkgDir, 'LICENSE');
if (fs.existsSync(license)) fs.copyFileSync(license, path.join(dest, 'LICENSE'));

const settingsPath = path.join(root, 'android', 'capacitor.settings.gradle');
const settings = fs.readFileSync(settingsPath, 'utf8');
const vendored = settings.replace(
  /new File\(['"][^'"]*node_modules[\\/]@capacitor[\\/]android[\\/]capacitor['"]\)/g,
  "new File('capacitor-android')",
);
if (!vendored.includes("new File('capacitor-android')")) {
  console.error('Could not point :capacitor-android at the vendored module. Check android/capacitor.settings.gradle.');
  process.exit(1);
}
fs.writeFileSync(settingsPath, vendored, 'utf8');
console.log('Android synced: web assets copied and Capacitor Android module vendored under android/capacitor-android.');
