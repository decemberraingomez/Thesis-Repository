/**
 * Author: December Rain Gomez
 * Date: November 30, 2026
 * Assignment Title: CSAPPD1 Final Project - Thesis Repository Search Engine
 */

const assert = require('node:assert/strict');
const test = require('node:test');
const express = require('express');

const { errorHandler } = require('./errorHandler');

const startTestApp = async () => {
  const app = express();
  app.use(express.json());

  app.post('/echo', (req, res) => res.status(200).json(req.body));

  app.get('/validation', (req, res, next) => {
    next({ name: 'ValidationError', errors: { title: { message: 'Title is required' } } });
  });

  app.get('/boom', (req, res, next) => next(new Error('boom')));

  app.use(errorHandler);

  const server = await new Promise((resolve) => {
    const listening = app.listen(0, () => resolve(listening));
  });

  return { server, baseUrl: `http://127.0.0.1:${server.address().port}` };
};

test('errorHandler', async (t) => {
  const { server, baseUrl } = await startTestApp();
  t.after(() => server.close());

  await t.test('returns 400 for a request body that is not valid JSON', async () => {
    const response = await fetch(`${baseUrl}/echo`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{"title": ',
    });

    assert.equal(response.status, 400);
    assert.deepEqual(await response.json(), { message: 'Request body must be valid JSON' });
  });

  await t.test('still accepts a valid JSON body', async () => {
    const response = await fetch(`${baseUrl}/echo`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Indexing' }),
    });

    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { title: 'Indexing' });
  });

  await t.test('returns 400 with details for validation errors', async () => {
    const response = await fetch(`${baseUrl}/validation`);

    assert.equal(response.status, 400);
    assert.deepEqual(await response.json(), {
      message: 'Validation failed',
      errors: ['Title is required'],
    });
  });

  await t.test('returns 500 for any other error', async () => {
    t.mock.method(console, 'error', () => undefined);
    const response = await fetch(`${baseUrl}/boom`);

    assert.equal(response.status, 500);
    assert.deepEqual(await response.json(), { message: 'Internal server error' });
  });
});
