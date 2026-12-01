/**
 * Author: Jezreel M. Onos
 * Date: November 30, 2026
 * Assignment Title: CSAPPD1 Final Project - Thesis Repository Search Engine
 */

const assert = require('node:assert/strict');
const test = require('node:test');
const cors = require('cors');
const express = require('express');

const {
  DEFAULT_ALLOWED_ORIGINS,
  buildCorsOptions,
  normalizeOrigin,
  parseAllowedOrigins,
} = require('./cors');

const startTestApp = async (allowedOrigins) => {
  const app = express();
  app.use(cors(buildCorsOptions(allowedOrigins)));
  app.get('/health', (req, res) => res.status(200).json({ status: 'ok' }));

  const server = await new Promise((resolve) => {
    const listening = app.listen(0, () => resolve(listening));
  });

  return { server, baseUrl: `http://127.0.0.1:${server.address().port}` };
};

test('cors allowlist', async (t) => {
  await t.test('normalizes configured origins and falls back to safe defaults', () => {
    assert.equal(normalizeOrigin('  HTTPS://Example.Vercel.App/  '), 'https://example.vercel.app');

    const configured = parseAllowedOrigins(
      ' http://localhost:4200/ , https://thesis-repository.vercel.app/ , '
    );
    assert.deepEqual([...configured], [
      'http://localhost:4200',
      'https://thesis-repository.vercel.app',
    ]);

    const fallback = parseAllowedOrigins('   ');
    assert.deepEqual([...fallback], DEFAULT_ALLOWED_ORIGINS.map(normalizeOrigin));
  });

  await t.test('allows an allowlisted origin and returns the CORS header', async () => {
    const { server, baseUrl } = await startTestApp('http://localhost:4200/');
    t.after(() => server.close());

    const response = await fetch(`${baseUrl}/health`, {
      headers: { Origin: 'http://localhost:4200' },
    });

    assert.equal(response.status, 200);
    assert.equal(response.headers.get('access-control-allow-origin'), 'http://localhost:4200');
    assert.deepEqual(await response.json(), { status: 'ok' });
  });

  await t.test('allows scoped team Vercel preview origins', async () => {
    const { server, baseUrl } = await startTestApp('http://localhost:4200');
    t.after(() => server.close());

    const previewOrigins = [
      'https://thesis-repository-git-fix-cors-rainicie.vercel.app',
      'https://thesis-repository-rainicie.vercel.app',
    ];

    for (const origin of previewOrigins) {
      const response = await fetch(`${baseUrl}/health`, {
        headers: { Origin: origin },
      });

      assert.equal(response.status, 200);
      assert.equal(response.headers.get('access-control-allow-origin'), origin);
      assert.deepEqual(await response.json(), { status: 'ok' });
    }
  });

  await t.test('rejects a spoofed Vercel look-alike origin', async () => {
    const { server, baseUrl } = await startTestApp('http://localhost:4200');
    t.after(() => server.close());

    const response = await fetch(`${baseUrl}/health`, {
      headers: { Origin: 'https://thesis-repository-evil.vercel.app' },
    });

    assert.equal(response.status, 200);
    assert.equal(response.headers.get('access-control-allow-origin'), null);
    assert.deepEqual(await response.json(), { status: 'ok' });
  });

  await t.test('omits the CORS header for an unrelated external origin', async () => {
    const { server, baseUrl } = await startTestApp('http://localhost:4200');
    t.after(() => server.close());

    const response = await fetch(`${baseUrl}/health`, {
      headers: { Origin: 'https://evil.example.com' },
    });

    assert.equal(response.status, 200);
    assert.equal(response.headers.get('access-control-allow-origin'), null);
    assert.deepEqual(await response.json(), { status: 'ok' });
  });

  await t.test('allows requests without an Origin header', async () => {
    const { server, baseUrl } = await startTestApp('http://localhost:4200');
    t.after(() => server.close());

    const response = await fetch(`${baseUrl}/health`);

    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { status: 'ok' });
  });
});
