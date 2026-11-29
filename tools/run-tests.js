#!/usr/bin/env node
/* Runs the unit test files with TMPDIR pointed at one fresh folder, then deletes that folder.
   The tests make a temp folder per server they start (mkdtemp under os.tmpdir()) and do not
   clean up; without this every `npm test` left ~50 folders behind and filled the disk.
   Usage: node tools/run-tests.js <test files...> */
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { spawnSync } = require('node:child_process');

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'hoggy-test-run-'));
let status = 1;
try {
  const r = spawnSync(process.execPath, ['--test', ...process.argv.slice(2)], {
    stdio: 'inherit',
    env: { ...process.env, TMPDIR: root, TMP: root, TEMP: root },
  });
  status = r.status === null ? 1 : r.status;
} finally {
  fs.rmSync(root, { recursive: true, force: true });
}
process.exit(status);
