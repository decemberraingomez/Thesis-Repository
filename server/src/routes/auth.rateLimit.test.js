/**
 * Author: Jezreel M. Onos
 * Date: November 30, 2026
 * Assignment Title: CSAPPD1 Final Project - Thesis Repository Search Engine
 */

const assert = require('node:assert/strict');
const test = require('node:test');
const express = require('express');

process.env.AUTH_SECRET = process.env.AUTH_SECRET || 'login-rate-limit-test-secret';
process.env.LOGIN_RATE_LIMIT_MAX = '3';

const { AdminUser } = require('../../../backend/dist/models/AdminUser.js');
const { hashPassword } = require('../auth/password');
const authRoutes = require('./auth');

const VALID_EMAIL = 'admin@ubaguio.edu';
const VALID_PASSWORD = 'CorrectPassword123!';
const INVALID_PASSWORD = 'WrongPassword123!';
const INVALID_CREDENTIALS_MESSAGE = 'Invalid admin email or password.';
const RATE_LIMIT_MESSAGE = 'Too many login attempts. Please try again later.';

const startTestApp = async () => {
  const app = express();
  app.use(express.json());
  app.use('/api/auth', authRoutes);

  const server = await new Promise((resolve) => {
    const listening = app.listen(0, () => resolve(listening));
  });

  return { server, baseUrl: `http://127.0.0.1:${server.address().port}` };
};

const postLogin = (baseUrl, email, password) =>
  fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });

test('rate limits repeated login attempts without limiting other auth routes', async (t) => {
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
  const findOneResults = [activeAdmin, null, null];

  AdminUser.findOne = () => ({
    exec: async () => findOneResults.shift() ?? null,
  });

  const { server, baseUrl } = await startTestApp();
  t.after(() => {
    AdminUser.findOne = originalFindOne;
    server.close();
  });

  const validLogin = await postLogin(baseUrl, VALID_EMAIL, VALID_PASSWORD);
  const validBody = await validLogin.json();

  assert.equal(validLogin.status, 200);
  assert.equal(typeof validBody.token, 'string');
  assert.ok(validBody.token.length > 0);
  assert.equal(validBody.user.email, VALID_EMAIL);

  for (let attempt = 2; attempt <= 3; attempt += 1) {
    const invalidLogin = await postLogin(baseUrl, VALID_EMAIL, INVALID_PASSWORD);

    assert.equal(invalidLogin.status, 401);
    assert.deepEqual(await invalidLogin.json(), { message: INVALID_CREDENTIALS_MESSAGE });
  }

  const limitedLogin = await postLogin(baseUrl, VALID_EMAIL, INVALID_PASSWORD);

  assert.equal(limitedLogin.status, 429);
  assert.ok(limitedLogin.headers.get('retry-after'));
  assert.deepEqual(await limitedLogin.json(), { message: RATE_LIMIT_MESSAGE });

  const meResponse = await fetch(`${baseUrl}/api/auth/me`);

  assert.equal(meResponse.status, 401);
  assert.notEqual(meResponse.status, 429);
});
