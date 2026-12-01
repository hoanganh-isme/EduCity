import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const [entry] = process.argv.slice(2);
assert(entry && entry.endsWith('.js'), 'Pass the emitted gameplay.js entry from a Vercel or TypeScript build.');
const loopback = /^(127\.0\.0\.1|localhost):\d+$/;
assert.match(process.env.FIRESTORE_EMULATOR_HOST ?? '', loopback);
assert.match(process.env.FIREBASE_AUTH_EMULATOR_HOST ?? '', loopback);

process.env.FIREBASE_PROJECT_ID = 'demo-educity';
process.env.CRON_SECRET = 'test-only-cron-secret';

// This process has no TypeScript loader, so Node resolves exactly the emitted files.
const { default: handler } = await import(pathToFileURL(resolve(entry)).href);
assert.equal(typeof handler, 'function');
const server = createServer(handler);
server.listen(0, '127.0.0.1');
await once(server, 'listening');
try {
  const address = server.address();
  assert(address && typeof address !== 'string');
  const url = `http://127.0.0.1:${address.port}/api/gameplay`;
  const unauthenticated = await fetch(url, { method: 'POST' });
  assert.equal(unauthenticated.status, 401);
  await unauthenticated.body?.cancel();
  console.log(`Native Node ${process.version} loaded gameplay.js and returned HTTP 401 without a token.`);

  const suite = spawn(process.execPath, ['--import', 'tsx', '--test', 'test/emulator.test.ts'], {
    cwd: fileURLToPath(new URL('..', import.meta.url)),
    env: { ...process.env, EDUCITY_GAMEPLAY_TEST_URL: url },
    stdio: 'inherit',
  });
  const [code] = await once(suite, 'exit');
  process.exitCode = code ?? 1;
} finally {
  await new Promise((done) => server.close(done));
}
