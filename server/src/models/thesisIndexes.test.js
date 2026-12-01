/**
 * Author: Jezreel M. Onos
 * Date: November 30, 2026
 * Assignment Title: CSAPPD1 Final Project - Thesis Repository Search Engine
 */

const assert = require('node:assert/strict');
const test = require('node:test');

const { initializeThesisIndexes } = require('./thesisIndexes');

const buildDuplicateKey = (thesis) =>
  `${String(thesis.title).toLowerCase()}::${thesis.authors.join('|').toLowerCase()}::${thesis.year}`;

const createFakeThesis = ({ records, conflictKeys = new Set() }) => {
  const updates = [];
  const calls = { createIndexes: 0, syncIndexes: 0 };

  return {
    updates,
    calls,
    model: {
      find: () => ({
        select: async () => records,
      }),
      exists: async ({ duplicateKey }) =>
        conflictKeys.has(duplicateKey) ? { _id: 'conflict' } : null,
      updateOne: async (filter, update) => {
        updates.push({ filter, update });
      },
      createIndexes: async () => {
        calls.createIndexes += 1;
      },
      syncIndexes: async () => {
        calls.syncIndexes += 1;
      },
    },
  };
};

const createLogger = () => {
  const logs = [];
  const warnings = [];

  return {
    logs,
    warnings,
    logger: {
      log: (...args) => logs.push(args.join(' ')),
      warn: (...args) => warnings.push(args.join(' ')),
    },
  };
};

test('thesis index initialization', async (t) => {
  await t.test('backfills missing keys and calls createIndexes, not syncIndexes', async () => {
    const fake = createFakeThesis({
      records: [{ _id: 'thesis-a', title: 'Unique Thesis', authors: ['Jezreel Onos'], year: 2026 }],
    });
    const { logs, warnings, logger } = createLogger();

    const result = await initializeThesisIndexes({
      Thesis: fake.model,
      buildDuplicateKey,
      logger,
    });

    assert.deepEqual(result, { updated: 1, skipped: 0 });
    assert.deepEqual(fake.updates[0].update, {
      $set: { duplicateKey: 'unique thesis::jezreel onos::2026' },
    });
    assert.equal(fake.calls.createIndexes, 1);
    assert.equal(fake.calls.syncIndexes, 0);
    assert.ok(logs.includes('Backfilled duplicate keys for 1 theses'));
    assert.ok(logs.includes('Thesis indexes created'));
    assert.deepEqual(warnings, []);
  });

  await t.test('unset null keys for skipped duplicates and logs the skipped count', async () => {
    const fake = createFakeThesis({
      records: [
        {
          _id: 'thesis-dup',
          title: 'Duplicate Thesis',
          authors: ['Jezreel Onos'],
          year: 2026,
          duplicateKey: null,
        },
      ],
      conflictKeys: new Set(['duplicate thesis::jezreel onos::2026']),
    });
    const { logs, warnings, logger } = createLogger();

    const result = await initializeThesisIndexes({
      Thesis: fake.model,
      buildDuplicateKey,
      logger,
    });

    assert.deepEqual(result, { updated: 0, skipped: 1 });
    assert.deepEqual(fake.updates[0].update, { $unset: { duplicateKey: 1 } });
    assert.equal(fake.calls.createIndexes, 1);
    assert.equal(fake.calls.syncIndexes, 0);
    assert.ok(
      warnings.includes(
        '[Thesis] Backfill skipped 1 legacy duplicate record(s) without assigning duplicateKey.'
      )
    );
    assert.ok(logs.includes('Thesis indexes created'));
  });
});
