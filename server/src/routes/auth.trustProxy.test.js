/**
 * Author: Jezreel M. Onos
 * Date: December 1, 2026
 * Assignment Title: CSAPPD1 Final Project - Thesis Repository Search Engine
 */

const assert = require('node:assert/strict');
const test = require('node:test');
const express = require('express');

process.env.AUTH_SECRET = process.env.AUTH_SECRET || 'trust-proxy-test-secret';
process.env.LOGIN_RATE_LIMIT_MAX = '2';

const { AdminUser } = require('../../../backend/dist/models/AdminUser.js');
const { hashPassword } = require('../auth/password');
const {
  DEFAULT_TRUST_PROXY_HOPS,
  resolveTrustProxy,
} = require('../config/trustProxy');
const authRoutes = require('./auth');

const VALID_EMAIL = 'admin@ubaguio.edu';
const VALID_PASSWORD = 'CorrectPassword123!';
const INVALID_PASSWORD = 'WrongPassword123!';

const startTestApp = async (trustProxy) => {
  const observedIps = [];
  const app = express();

  app.set('trust proxy', trustProxy);

  app.use((req, res, next) => {
    observedIps.push(req.ip);
    next();
  });
  app.use(express.json());
  app.use('/api/auth', authRoutes);

  const server = await new Promise((resolve) => {
    const listening = app.listen(0, () => resolve(listening));
  });

  return {
    server,
    baseUrl: `http://127.0.0.1:${server.address().port}`,
    observedIps,
  };
};

const postLogin = (baseUrl, email, password, forwardedFor) => {
  const headers = { 'Content-Type': 'application/json' };

  if (forwardedFor !== undefined) {
    headers['X-Forwarded-For'] = forwardedFor;
  }

  return fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ email, password }),
  });
};

const mockActiveAdmin = (t) => {
  const originalFindOne = AdminUser.findOne;
  const { passwordHash, passwordSalt } = hashPassword(VALID_PASSWORD);
  const activeAdmin = {
    _id: '65f1d1f1f1f1f1f1f1f1f1f1',
    name: 'Library Administrator',
    email: VALID_EMAIL,
    role: 'admin',
    isActive: true,
    passwordHash,
    passwordSalt,
    tokenVersion: 0,
  };

  AdminUser.findOne = () => ({
    exec: async () => activeAdmin,
  });

  t.after(() => {
    AdminUser.findOne = originalFindOne;
  });
};

test('resolveTrustProxy defaults to three verified hops and coerces numeric overrides', () => {
  assert.equal(DEFAULT_TRUST_PROXY_HOPS, 3);
  assert.equal(resolveTrustProxy(undefined), 3);
  assert.equal(resolveTrustProxy(''), 3);
  assert.equal(resolveTrustProxy('   '), 3);
  assert.equal(resolveTrustProxy('1'), 1);
  assert.equal(resolveTrustProxy('0'), 0);
  assert.equal(typeof resolveTrustProxy('2'), 'number');
  assert.equal(resolveTrustProxy('2'), 2);
  assert.equal(resolveTrustProxy(' 3 '), 3);
  assert.equal(resolveTrustProxy('loopback'), 'loopback');
  assert.equal(resolveTrustProxy('false'), 0);
  assert.equal(resolveTrustProxy('FALSE'), 0);
  assert.throws(
    () => resolveTrustProxy('true'),
    /Invalid TRUST_PROXY="true": trusting all proxies allows X-Forwarded-For spoofing/
  );
  assert.throws(
    () => resolveTrustProxy('TRUE'),
    /Specify an explicit hop count \(e\.g\., 3\) or trusted subnet\./
  );
});

test('resolveTrustProxy(undefined) ignores an exported TRUST_PROXY and stays deterministic', () => {
  const original = process.env.TRUST_PROXY;
  process.env.TRUST_PROXY = '0';

  try {
    assert.equal(resolveTrustProxy(undefined), 3);
    assert.equal(resolveTrustProxy(''), 3);
    assert.equal(resolveTrustProxy(process.env.TRUST_PROXY), 0);
  } finally {
    if (original === undefined) {
      delete process.env.TRUST_PROXY;
    } else {
      process.env.TRUST_PROXY = original;
    }
  }
});

test('resolves real client IP across one hop and ignores spoofed X-Forwarded-For prefixes', async (t) => {
  mockActiveAdmin(t);
  const { server, baseUrl, observedIps } = await startTestApp(resolveTrustProxy('1'));

  t.after(() => {
    server.close();
  });

  const spoofedChains = [
    '198.51.100.1, 203.0.113.50',
    '198.51.100.2, 203.0.113.50',
    '198.51.100.99, 203.0.113.50',
  ];

  const first = await postLogin(baseUrl, VALID_EMAIL, INVALID_PASSWORD, spoofedChains[0]);
  assert.equal(first.status, 401);

  const second = await postLogin(baseUrl, VALID_EMAIL, INVALID_PASSWORD, spoofedChains[1]);
  assert.equal(second.status, 401);

  const third = await postLogin(baseUrl, VALID_EMAIL, INVALID_PASSWORD, spoofedChains[2]);
  assert.equal(third.status, 429);
  assert.ok(third.headers.get('retry-after'));

  assert.deepEqual(observedIps, ['203.0.113.50', '203.0.113.50', '203.0.113.50']);

  const otherClientFailed = await postLogin(
    baseUrl,
    VALID_EMAIL,
    INVALID_PASSWORD,
    '203.0.113.88'
  );
  assert.equal(otherClientFailed.status, 401);

  const otherClientValid = await postLogin(
    baseUrl,
    VALID_EMAIL,
    VALID_PASSWORD,
    '203.0.113.88'
  );
  assert.equal(otherClientValid.status, 200);

  assert.equal(observedIps[3], '203.0.113.88');
  assert.equal(observedIps[4], '203.0.113.88');

  const thirdClientIp = await postLogin(baseUrl, VALID_EMAIL, INVALID_PASSWORD, '203.0.113.77');
  assert.equal(thirdClientIp.status, 401);
  assert.equal(observedIps[5], '203.0.113.77');

  const noForwardedHeader = await postLogin(baseUrl, VALID_EMAIL, INVALID_PASSWORD);
  assert.equal(noForwardedHeader.status, 401);
  assert.ok(
    observedIps[6] === '::ffff:127.0.0.1' || observedIps[6] === '127.0.0.1',
    `expected loopback req.ip without X-Forwarded-For, got ${observedIps[6]}`
  );
});

test('default TRUST_PROXY=3 resolves the real client across the spoofed, client, Cloudflare, Render chain', async (t) => {
  mockActiveAdmin(t);
  const { server, baseUrl, observedIps } = await startTestApp(resolveTrustProxy(undefined));

  t.after(() => {
    server.close();
  });

  // Production chain, left to right: spoofed prefix, real client, Cloudflare edge,
  // Render internal hop. The loopback socket stands in for Render's edge peer, so the
  // default three trusted hops stop before the spoofed prefix and resolve to the client.
  const spoofedChains = [
    '198.51.100.1, 203.0.113.7, 172.70.142.10, 10.0.0.1',
    '198.51.100.2, 203.0.113.7, 172.70.142.10, 10.0.0.1',
    '198.51.100.99, 203.0.113.7, 172.70.142.10, 10.0.0.1',
  ];

  const first = await postLogin(baseUrl, VALID_EMAIL, INVALID_PASSWORD, spoofedChains[0]);
  assert.equal(first.status, 401);

  const second = await postLogin(baseUrl, VALID_EMAIL, INVALID_PASSWORD, spoofedChains[1]);
  assert.equal(second.status, 401);

  const third = await postLogin(baseUrl, VALID_EMAIL, INVALID_PASSWORD, spoofedChains[2]);
  assert.equal(third.status, 429);
  assert.ok(third.headers.get('retry-after'));

  assert.deepEqual(observedIps, ['203.0.113.7', '203.0.113.7', '203.0.113.7']);
});
