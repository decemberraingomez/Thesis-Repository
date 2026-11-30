/**
 * Author: Jezreel M. Onos
 * Date: November 30, 2026
 * Assignment Title: CSAPPD1 Final Project - Thesis Repository Search Engine
 */

const backfillThesisDuplicateKeys = async ({ Thesis, buildDuplicateKey, logger = console }) => {
  const missing = await Thesis.find({
    $or: [{ duplicateKey: { $exists: false } }, { duplicateKey: null }, { duplicateKey: '' }],
  }).select('_id title authors year');
  let updated = 0;
  let skipped = 0;

  for (const thesis of missing) {
    try {
      const duplicateKey = buildDuplicateKey(thesis);
      const conflict = await Thesis.exists({ duplicateKey, _id: { $ne: thesis._id } });

      if (conflict) {
        await Thesis.updateOne({ _id: thesis._id }, { $unset: { duplicateKey: 1 } });
        skipped += 1;
        continue;
      }

      await Thesis.updateOne({ _id: thesis._id }, { $set: { duplicateKey } });
      updated += 1;
    } catch (error) {
      logger.warn('Skipping duplicate-key backfill for one thesis:', error.message);
    }
  }

  if (updated > 0) {
    logger.log(`Backfilled duplicate keys for ${updated} theses`);
  }

  if (skipped > 0) {
    logger.warn(
      `[Thesis] Backfill skipped ${skipped} legacy duplicate record(s) without assigning duplicateKey.`
    );
  }

  return { updated, skipped };
};

const initializeThesisIndexes = async ({ Thesis, buildDuplicateKey, logger = console }) => {
  const result = await backfillThesisDuplicateKeys({ Thesis, buildDuplicateKey, logger });

  await Thesis.createIndexes();
  logger.log('Thesis indexes created');

  return result;
};

module.exports = {
  backfillThesisDuplicateKeys,
  initializeThesisIndexes,
};
