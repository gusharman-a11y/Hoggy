'use strict';
/* A free TCP port from the operating system (listen on port 0), for every test helper that starts a server (review r8,
   fix 9). A random port could already be held by another test run on the same machine: the start-up then hit the
   other run's server or failed with EADDRINUSE (the "fetch failed" flakes of rounds 5b to 8). */
const { execFileSync } = require('node:child_process');
function freePort() {
  return +execFileSync(process.execPath, ['-e', "const s = require('node:net').createServer().listen(0, '127.0.0.1', () => { process.stdout.write(String(s.address().port)); s.close(); })"], { encoding: 'utf8' });
}
module.exports = { freePort };
