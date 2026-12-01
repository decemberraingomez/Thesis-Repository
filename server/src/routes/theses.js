/**
 * Author: Jezreel M. Onos
 * Co-author: December Rain Gomez
 * Date: November 30, 2026
 * Assignment Title: CSAPPD1 Final Project - Thesis Repository Search Engine
 */

const express = require('express');
const mongoose = require('mongoose');
const {
  Thesis,
  THESIS_CATEGORIES,
  THESIS_STATUSES,
  buildDuplicateKey,
} = require('../../../backend/dist/models/Thesis.js');
const { requireAdmin } = require('../middleware/requireAdmin');

const router = express.Router();

const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const isNonEmptyString = (value) => typeof value === 'string' && value.trim().length > 0;

const hasField = (payload, field) => Object.prototype.hasOwnProperty.call(payload, field);

const DUPLICATE_THESIS_MESSAGE =
  'A duplicate thesis record with the same title, authors, and year already exists.';

const sendDuplicateConflict = (res) =>
  res.status(409).json({ message: DUPLICATE_THESIS_MESSAGE, field: 'title' });

const isDuplicateKeyError = (error) => Boolean(error && error.code === 11000);

const findDuplicateThesis = (duplicateKey, excludeId) => {
  const filter = { duplicateKey };

  if (excludeId) {
    filter._id = { $ne: excludeId };
  }

  return Thesis.findOne(filter).select('_id').exec();
};

const MAX_DEPARTMENT_LENGTH = 120;
const MAX_KEYWORDS = 15;
const MAX_KEYWORD_LENGTH = 40;

const isKeywordsInput = (value) =>
  typeof value === 'string' ||
  (Array.isArray(value) && value.every((item) => typeof item === 'string'));

const normalizeKeywords = (value) => {
  const items = Array.isArray(value) ? value : typeof value === 'string' ? value.split(',') : [];
  const seen = new Set();
  const keywords = [];

  items.forEach((item) => {
    const keyword = item.trim().replace(/\s+/g, ' ');
    const key = keyword.toLowerCase();

    if (keyword.length > 0 && !seen.has(key)) {
      seen.add(key);
      keywords.push(keyword);
    }
  });

  return keywords;
};

const normalizeThesisPayload = (payload) => {
  const normalized = { ...payload };

  if (
    Object.prototype.hasOwnProperty.call(payload, 'department') &&
    typeof payload.department === 'string'
  ) {
    normalized.department = payload.department.trim();
  }

  if (
    Object.prototype.hasOwnProperty.call(payload, 'keywords') &&
    isKeywordsInput(payload.keywords)
  ) {
    normalized.keywords = normalizeKeywords(payload.keywords);
  }

  return normalized;
};

const isValidYear = (value) => {
  const currentYear = new Date().getFullYear();
  return Number.isInteger(value) && value >= 2000 && value <= currentYear + 1;
};

const validateThesisPayload = (payload, isPartial = false) => {
  const errors = [];
  const has = (field) => Object.prototype.hasOwnProperty.call(payload, field);

  if (!isPartial || has('title')) {
    if (!isNonEmptyString(payload.title)) {
      errors.push('Title is required');
    } else if (payload.title.trim().length > 200) {
      errors.push('Title cannot exceed 200 characters');
    }
  }

  if (!isPartial || has('abstract')) {
    if (!isNonEmptyString(payload.abstract)) {
      errors.push('Abstract is required');
    }
  }

  if (!isPartial || has('authors')) {
    const authors = payload.authors;
    const isValidAuthors =
      Array.isArray(authors) &&
      authors.length > 0 &&
      authors.every((author) => isNonEmptyString(author));

    if (!isValidAuthors) {
      errors.push('At least one valid author is required');
    }
  }

  if (!isPartial || has('adviser')) {
    if (!isNonEmptyString(payload.adviser)) {
      errors.push('Adviser name is required');
    }
  }

  if (!isPartial || has('year')) {
    if (!isValidYear(payload.year)) {
      errors.push(`Year must be a whole number between 2000 and ${new Date().getFullYear() + 1}`);
    }
  }

  if (has('department')) {
    if (typeof payload.department !== 'string') {
      errors.push('Department must be a string');
    } else if (payload.department.trim().length > MAX_DEPARTMENT_LENGTH) {
      errors.push('Department must not exceed 120 characters.');
    }
  }

  if (has('keywords')) {
    if (!isKeywordsInput(payload.keywords)) {
      errors.push('Keywords must be a comma-separated string or an array of strings');
    } else {
      const keywords = normalizeKeywords(payload.keywords);

      if (keywords.length > MAX_KEYWORDS) {
        errors.push('A maximum of 15 keywords is allowed.');
      }

      if (keywords.some((keyword) => keyword.length > MAX_KEYWORD_LENGTH)) {
        errors.push('Each keyword must not exceed 40 characters.');
      }
    }
  }

  if (!isPartial || has('category')) {
    if (!THESIS_CATEGORIES.includes(payload.category)) {
      errors.push(`Category must be one of: ${THESIS_CATEGORIES.join(', ')}`);
    }
  }

  if (has('status') && !THESIS_STATUSES.includes(payload.status)) {
    errors.push(`Status must be one of: ${THESIS_STATUSES.join(', ')}`);
  }

  if (!isPartial || has('defenseDate')) {
    if (!payload.defenseDate || Number.isNaN(new Date(payload.defenseDate).getTime())) {
      errors.push('A valid defense date is required');
    }
  }

  return errors;
};

const sendNotFound = (res) => res.status(404).json({ message: 'Thesis not found' });

const SORT_OPTIONS = {
  newest: { createdAt: -1 },
  oldest: { createdAt: 1 },
  title: { title: 1 },
  year: { year: -1, createdAt: -1 },
};

const resolveSort = (value) =>
  typeof value === 'string' && Object.prototype.hasOwnProperty.call(SORT_OPTIONS, value)
    ? SORT_OPTIONS[value]
    : SORT_OPTIONS.newest;

router.get('/', async (req, res, next) => {
  try {
    const { category, status, year, search, sort } = req.query;
    const filter = {};

    if (category) {
      filter.category = category;
    }

    if (status) {
      filter.status = status;
    }

    if (year !== undefined && year !== '') {
      const parsedYear = Number(year);

      if (!Number.isInteger(parsedYear)) {
        return res.status(400).json({ message: 'Year must be a whole number' });
      }

      filter.year = parsedYear;
    }

    if (search) {
      const pattern = new RegExp(escapeRegExp(String(search).trim()), 'i');
      filter.$or = [
        { title: pattern },
        { abstract: pattern },
        { authors: pattern },
        { adviser: pattern },
        { category: pattern },
        { department: pattern },
        { keywords: pattern },
      ];
    }

    const theses = await Thesis.find(filter)
      .collation({ locale: 'en', strength: 1 })
      .sort(resolveSort(sort));
    return res.status(200).json(theses);
  } catch (error) {
    return next(error);
  }
});

router.get('/summary', async (req, res, next) => {
  try {
    const groups = await Thesis.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]);
    const countByStatus = new Map(groups.map((group) => [group._id, group.count]));
    const statuses = THESIS_STATUSES.map((status) => ({
      status,
      count: countByStatus.get(status) ?? 0,
    }));
    const total = statuses.reduce((sum, item) => sum + item.count, 0);

    return res.status(200).json({ total, statuses });
  } catch (error) {
    return next(error);
  }
});

router.post('/', requireAdmin, async (req, res, next) => {
  try {
    const payload = normalizeThesisPayload(req.body);
    const validationErrors = validateThesisPayload(payload);

    if (validationErrors.length > 0) {
      return res.status(400).json({ message: 'Validation failed', errors: validationErrors });
    }

    const duplicateKey = buildDuplicateKey(payload);
    const duplicate = await findDuplicateThesis(duplicateKey);

    if (duplicate) {
      return sendDuplicateConflict(res);
    }

    const thesis = await Thesis.create({ ...payload, duplicateKey });
    return res.status(201).json(thesis);
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      return sendDuplicateConflict(res);
    }

    return next(error);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid thesis id' });
    }

    const thesis = await Thesis.findById(req.params.id);

    if (!thesis) {
      return sendNotFound(res);
    }

    return res.status(200).json(thesis);
  } catch (error) {
    return next(error);
  }
});

const updateThesis = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid thesis id' });
    }

    const payload = normalizeThesisPayload(req.body);
    const validationErrors = validateThesisPayload(payload, true);

    if (validationErrors.length > 0) {
      return res.status(400).json({ message: 'Validation failed', errors: validationErrors });
    }

    const existing = await Thesis.findById(req.params.id);

    if (!existing) {
      return sendNotFound(res);
    }

    const duplicateKey = buildDuplicateKey({
      title: hasField(payload, 'title') ? payload.title : existing.title,
      authors: hasField(payload, 'authors') ? payload.authors : existing.authors,
      year: hasField(payload, 'year') ? payload.year : existing.year,
    });
    const duplicate = await findDuplicateThesis(duplicateKey, req.params.id);

    if (duplicate) {
      return sendDuplicateConflict(res);
    }

    const thesis = await Thesis.findByIdAndUpdate(
      req.params.id,
      { ...payload, duplicateKey },
      {
        new: true,
        runValidators: true,
      }
    );

    if (!thesis) {
      return sendNotFound(res);
    }

    return res.status(200).json(thesis);
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      return sendDuplicateConflict(res);
    }

    return next(error);
  }
};

router.put('/:id', requireAdmin, updateThesis);
router.patch('/:id', requireAdmin, updateThesis);

router.delete('/:id', requireAdmin, async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid thesis id' });
    }

    const thesis = await Thesis.findByIdAndDelete(req.params.id);

    if (!thesis) {
      return sendNotFound(res);
    }

    return res.status(200).json({ message: 'Thesis deleted' });
  } catch (error) {
    return next(error);
  }
});

module.exports = router;
