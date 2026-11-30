import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { once } from 'node:events';
import test from 'node:test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = path.dirname(fileURLToPath(import.meta.url));

async function getAvailablePort() {
  const server = createServer();
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const { port } = server.address();
  await new Promise((resolve, reject) => {
    server.close(error => error ? reject(error) : resolve());
  });
  return port;
}

function delay(milliseconds) {
  return new Promise(resolve => setTimeout(resolve, milliseconds));
}

async function waitForHealth(url, serverProcess, exited) {
  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    if (serverProcess.exitCode !== null) {
      await exited;
      throw new Error('The npm-start entry point exited before becoming ready.');
    }

    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(1000) });
      if (response.ok) return;
    } catch {
      await delay(100);
    }
  }
  throw new Error('The npm-start entry point did not become ready in time.');
}

test('npm-start entry point serves the mounted SMTP diagnostic over HTTP in development', async t => {
  const port = await getAvailablePort();
  const serverProcess = spawn(process.execPath, ['server.mjs'], {
    cwd: projectRoot,
    env: {
      ...process.env,
      NODE_ENV: 'development',
      HOST: '127.0.0.1',
      PORT: String(port),
      GMAIL_SMTP_USER: 'not-an-email',
      GMAIL_SMTP_APP_PASSWORD: 'test-only-not-an-app-password'
    },
    stdio: 'ignore'
  });
  const exited = once(serverProcess, 'exit');
  t.after(async () => {
    if (serverProcess.exitCode === null) serverProcess.kill();
    if (serverProcess.exitCode === null) {
      await Promise.race([exited, delay(2000)]);
    }
  });

  const baseUrl = `http://127.0.0.1:${port}`;
  await waitForHealth(`${baseUrl}/api/health`, serverProcess, exited);

  const response = await fetch(`${baseUrl}/api/diagnostics/smtp`);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    configured: false,
    smtpReachable: false,
    verified: false,
    errorCode: 'SMTP_NOT_CONFIGURED'
  });
});
