/**
 * Author: Jezreel M. Onos
 * Date: November 30, 2026
 * Assignment Title: CSAPPD1 Final Project - Thesis Repository Search Engine
 */

const assert = require('node:assert/strict');
const test = require('node:test');
const express = require('express');

process.env.AUTH_SECRET = process.env.AUTH_SECRET || 'thesis-metadata-test-secret';

const { Thesis } = require('../../../backend/dist/models/Thesis.js');
const { AdminUser } = require('../../../backend/dist/models/AdminUser.js');
const { createAuthToken } = require('../auth/token');
const { errorHandler } = require('../middleware/errorHandler');
const thesisRoutes = require('./theses');

const ADMIN_ID = '65f1d1f1f1f1f1f1f1f1f1f1';
const THESIS_ID = '65f1d1f1f1f1f1f1f1f1f1f2';

const admin = {
  _id: ADMIN_ID,
  name: 'Library Administrator',
  email: 'admin@ubaguio.edu',
  role: 'admin',
  isActive: true,
  tokenVersion: 0,
};

const token = createAuthToken(admin);

const validPayload = () => ({
  title: 'Metadata Validation Thesis',
  abstract: 'Testing department and keyword validation.',
  authors: ['Jezreel Onos'],
  adviser: 'Prof. L. Mendoza',
  year: 2026,
  department: '  School of Information Technology  ',
  keywords: ['A, B', 'Machine Learning', '  Search   Engine  '],
  category: 'Software Engineering',
  status: 'Under Review',
  defenseDate: '2026-11-30',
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

const requestThesis = (baseUrl, method, path, body) =>
  fetch(`${baseUrl}/api/theses${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

const assertValidationErrors = async (response, expectedMessage) => {
  assert.equal(response.status, 400);
  const body = await response.json();
  assert.equal(body.message, 'Validation failed');
  assert.ok(body.errors.includes(expectedMessage));
};

test('thesis metadata validation', async (t) => {
  const originalAdminFindById = AdminUser.findById;
  AdminUser.findById = () => ({ exec: async () => admin });
  const { server, baseUrl } = await startTestApp();

  t.after(() => {
    AdminUser.findById = originalAdminFindById;
    server.close();
  });

  await t.test('rejects a department longer than 120 characters', async (t) => {
    patchModel(t, {
      create: async () => {
        throw new Error('create should not run for invalid metadata');
      },
    });

    const response = await requestThesis(baseUrl, 'POST', '', {
      ...validPayload(),
      department: 'D'.repeat(121),
    });

    await assertValidationErrors(response, 'Department must not exceed 120 characters.');
  });

  await t.test('rejects more than 15 normalized keywords', async (t) => {
    patchModel(t, {
      create: async () => {
        throw new Error('create should not run for invalid metadata');
      },
    });

    const response = await requestThesis(baseUrl, 'POST', '', {
      ...validPayload(),
      keywords: Array.from({ length: 16 }, (_, index) => `keyword-${index + 1}`),
    });

    await assertValidationErrors(response, 'A maximum of 15 keywords is allowed.');
  });

  await t.test('rejects an individual keyword longer than 40 characters', async (t) => {
    patchModel(t, {
      create: async () => {
        throw new Error('create should not run for invalid metadata');
      },
    });

    const response = await requestThesis(baseUrl, 'POST', '', {
      ...validPayload(),
      keywords: ['K'.repeat(41)],
    });

    await assertValidationErrors(response, 'Each keyword must not exceed 40 characters.');
  });

  await t.test('normalizes valid metadata and preserves comma-containing keywords', async (t) => {
    let createdPayload = null;
    patchModel(t, {
      findOne: () => ({
        select: () => ({
          exec: async () => null,
        }),
      }),
      create: async (payload) => {
        createdPayload = payload;
        return { ...payload, _id: THESIS_ID };
      },
    });

    const response = await requestThesis(baseUrl, 'POST', '', validPayload());
    const body = await response.json();

    assert.equal(response.status, 201);
    assert.equal(body.department, 'School of Information Technology');
    assert.deepEqual(createdPayload.keywords, ['A, B', 'Machine Learning', 'Search Engine']);
  });

  await t.test('rejects oversized metadata on update', async (t) => {
    patchModel(t, {
      findByIdAndUpdate: async () => {
        throw new Error('findByIdAndUpdate should not run for invalid metadata');
      },
    });

    const departmentResponse = await requestThesis(baseUrl, 'PUT', `/${THESIS_ID}`, {
      department: 'D'.repeat(121),
    });
    await assertValidationErrors(
      departmentResponse,
      'Department must not exceed 120 characters.'
    );

    const keywordsResponse = await requestThesis(baseUrl, 'PUT', `/${THESIS_ID}`, {
      keywords: Array.from({ length: 16 }, (_, index) => `keyword-${index + 1}`),
    });
    await assertValidationErrors(keywordsResponse, 'A maximum of 15 keywords is allowed.');

    const keywordLengthResponse = await requestThesis(baseUrl, 'PUT', `/${THESIS_ID}`, {
      keywords: ['K'.repeat(41)],
    });
    await assertValidationErrors(
      keywordLengthResponse,
      'Each keyword must not exceed 40 characters.'
    );
  });

  await t.test('enforces metadata limits at the Mongoose schema level', async () => {
    const baseDocument = {
      title: 'Schema Validation Thesis',
      abstract: 'Schema-level validation check.',
      authors: ['Jezreel Onos'],
      adviser: 'Prof. L. Mendoza',
      year: 2026,
      category: 'Software Engineering',
      status: 'Under Review',
      defenseDate: new Date('2026-11-30'),
    };

    const validateDocument = async (document, field, expectedMessage) => {
      const error = await document.validate().then(
        () => null,
        (validationError) => validationError
      );

      assert.ok(error);
      assert.ok(error.errors[field]);
      assert.equal(error.errors[field].message, expectedMessage);
    };

    await validateDocument(
      new Thesis({
        ...baseDocument,
        department: 'D'.repeat(121),
        keywords: [],
      }),
      'department',
      'Department must not exceed 120 characters.'
    );

    await validateDocument(
      new Thesis({
        ...baseDocument,
        department: 'School of Information Technology',
        keywords: Array.from({ length: 16 }, (_, index) => `keyword-${index + 1}`),
      }),
      'keywords',
      'A maximum of 15 keywords is allowed.'
    );

    await validateDocument(
      new Thesis({
        ...baseDocument,
        department: 'School of Information Technology',
        keywords: ['K'.repeat(41)],
      }),
      'keywords',
      'Each keyword must not exceed 40 characters.'
    );
  });
});
