/**
 * Author: Jezreel M. Onos
 * Date: November 30, 2026
 * Assignment Title: CSAPPD1 Final Project - Thesis Repository Search Engine
 */

const assert = require('node:assert/strict');
const test = require('node:test');
const express = require('express');

process.env.AUTH_SECRET = process.env.AUTH_SECRET || 'duplicate-thesis-test-secret';

const { Thesis, buildDuplicateKey } = require('../../../backend/dist/models/Thesis.js');
const { AdminUser } = require('../../../backend/dist/models/AdminUser.js');
const { createAuthToken } = require('../auth/token');
const { errorHandler } = require('../middleware/errorHandler');
const thesisRoutes = require('./theses');

const ADMIN_ID = '65f1d1f1f1f1f1f1f1f1f1f1';
const THESIS_ID = '65f1d1f1f1f1f1f1f1f1f1f2';
const OTHER_THESIS_ID = '65f1d1f1f1f1f1f1f1f1f1f3';
const DUPLICATE_MESSAGE =
  'A duplicate thesis record with the same title, authors, and year already exists.';

const admin = {
  _id: ADMIN_ID,
  name: 'Library Administrator',
  email: 'admin@ubaguio.edu',
  role: 'admin',
  isActive: true,
  tokenVersion: 0,
};

const token = createAuthToken(admin);

const existingThesis = {
  _id: THESIS_ID,
  title: 'Institutional Academic Repository',
  abstract: 'A decoupled single-page application for thesis metadata.',
  authors: ['Jim Magnus Andrada', 'December Rain Gomez'],
  adviser: 'Prof. L. Mendoza',
  year: 2026,
  category: 'Web & Mobile Development',
  status: 'Under Review',
  defenseDate: new Date('2026-11-05'),
};

const validCreatePayload = () => ({
  title: '  Automated   Lost and Found  ',
  abstract: 'A civic web platform for returning lost items.',
  authors: ['December Rain Gomez', 'Jezreel Onos'],
  adviser: 'Engr. R. Santos',
  year: 2026,
  category: 'Artificial Intelligence',
  status: 'Under Review',
  defenseDate: '2026-05-15',
});

const startTestApp = async () => {
  const app = express();
  app.use(express.json());
  app.use('/api/theses', thesisRoutes);
  app.use(errorHandler);

  const server = await new Promise((resolve) => {
    const listening = app.listen(0, () => resolve(listening));
  });

  return { server, baseUrl: `http://127.0.0.1:${server.address().port}` };
};

const patchModel = (t, overrides) => {
  const originals = {};

  Object.entries(overrides).forEach(([key, value]) => {
    originals[key] = Thesis[key];
    Thesis[key] = value;
  });

  t.after(() => {
    Object.keys(overrides).forEach((key) => {
      Thesis[key] = originals[key];
    });
  });
};

const duplicateQuery = (result) => () => ({
  select: () => ({
    exec: async () => result,
  }),
});

const requestThesis = (baseUrl, method, path, body) =>
  fetch(`${baseUrl}/api/theses${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

test('thesis duplicate prevention', async (t) => {
  const originalAdminFindById = AdminUser.findById;
  AdminUser.findById = () => ({ exec: async () => admin });
  const { server, baseUrl } = await startTestApp();

  t.after(() => {
    AdminUser.findById = originalAdminFindById;
    server.close();
  });

  await t.test('normalizes title, author order, spacing, and year into one key', () => {
    const key = buildDuplicateKey({
      title: '  Automated   LOST and Found ',
      authors: [' Jezreel   Onos ', 'DECEMBER RAIN GOMEZ', ''],
      year: '2026',
    });

    assert.equal(key, 'automated lost and found::december rain gomez|jezreel onos::2026');
  });

  await t.test('returns 409 for an existing normalized duplicate on create', async (t) => {
    patchModel(t, {
      findOne: duplicateQuery({ _id: OTHER_THESIS_ID }),
      create: async () => {
        throw new Error('create should not be called for a known duplicate');
      },
    });

    const response = await requestThesis(baseUrl, 'POST', '', validCreatePayload());

    assert.equal(response.status, 409);
    assert.deepEqual(await response.json(), { message: DUPLICATE_MESSAGE, field: 'title' });
  });

  await t.test('maps a MongoDB E11000 create error to 409', async (t) => {
    patchModel(t, {
      findOne: duplicateQuery(null),
      create: async () => {
        const error = new Error('E11000 duplicate key error');
        error.code = 11000;
        throw error;
      },
    });

    const response = await requestThesis(baseUrl, 'POST', '', validCreatePayload());

    assert.equal(response.status, 409);
    assert.deepEqual(await response.json(), { message: DUPLICATE_MESSAGE, field: 'title' });
  });

  await t.test('creates a unique thesis with a stored duplicate key', async (t) => {
    let storedPayload = null;
    patchModel(t, {
      findOne: duplicateQuery(null),
      create: async (payload) => {
        storedPayload = payload;
        return { ...payload, _id: OTHER_THESIS_ID };
      },
    });

    const response = await requestThesis(baseUrl, 'POST', '', validCreatePayload());
    const body = await response.json();

    assert.equal(response.status, 201);
    assert.equal(body._id, OTHER_THESIS_ID);
    assert.equal(storedPayload.duplicateKey, buildDuplicateKey(validCreatePayload()));
  });

  await t.test('allows updating an existing record without conflicting with itself', async (t) => {
    let duplicateFilter = null;
    let updatePayload = null;
    patchModel(t, {
      findById: async () => existingThesis,
      findOne: (filter) => {
        duplicateFilter = filter;
        return {
          select: () => ({
            exec: async () => null,
          }),
        };
      },
      findByIdAndUpdate: async (id, update) => {
        updatePayload = update;
        return { ...existingThesis, ...update, _id: id };
      },
    });

    const response = await requestThesis(baseUrl, 'PUT', `/${THESIS_ID}`, {
      status: 'Approved',
    });
    const body = await response.json();

    assert.equal(response.status, 200);
    assert.equal(body.status, 'Approved');
    assert.equal(duplicateFilter._id.$ne, THESIS_ID);
    assert.equal(duplicateFilter.duplicateKey, buildDuplicateKey(existingThesis));
    assert.equal(updatePayload.duplicateKey, buildDuplicateKey(existingThesis));
  });

  await t.test('returns 409 when an update collides with another thesis', async (t) => {
    patchModel(t, {
      findById: async () => existingThesis,
      findOne: duplicateQuery({ _id: OTHER_THESIS_ID }),
      findByIdAndUpdate: async () => {
        throw new Error('findByIdAndUpdate should not be called for a known duplicate');
      },
    });

    const response = await requestThesis(baseUrl, 'PUT', `/${THESIS_ID}`, {
      title: '  AUTOMATED   LOST AND FOUND  ',
      authors: ['JEZREEL ONOS', 'december rain gomez'],
      year: 2026,
    });

    assert.equal(response.status, 409);
    assert.deepEqual(await response.json(), { message: DUPLICATE_MESSAGE, field: 'title' });
  });

  await t.test('maps a MongoDB E11000 update error to 409', async (t) => {
    patchModel(t, {
      findById: async () => existingThesis,
      findOne: duplicateQuery(null),
      findByIdAndUpdate: async () => {
        const error = new Error('E11000 duplicate key error');
        error.code = 11000;
        throw error;
      },
    });

    const response = await requestThesis(baseUrl, 'PUT', `/${THESIS_ID}`, {
      status: 'Published',
    });

    assert.equal(response.status, 409);
    assert.deepEqual(await response.json(), { message: DUPLICATE_MESSAGE, field: 'title' });
  });
});
