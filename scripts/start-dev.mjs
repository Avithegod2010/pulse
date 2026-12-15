import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const port = process.argv[2] ?? '5173';
const logFile = path.resolve('scripts/dev-server.log');
const out = fs.openSync(logFile, 'a');
const viteBin = path.resolve('node_modules/vite/bin/vite.js');
const child = spawn(process.execPath, [viteBin, '--port', port, '--strictPort'], {
  detached: true,
  stdio: ['ignore', out, out],
  cwd: process.cwd(),
  windowsHide: true,
});
child.unref();
console.log('spawned vite pid', child.pid, 'port', port);
