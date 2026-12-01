/**
 * Author: Jezreel M. Onos
 * Date: November 23, 2026
 * Assignment Title: CSAPPD1 Final Project - Thesis Repository Search Engine
 */

const crypto = require('crypto');
const express = require('express');
const { rateLimit } = require('express-rate-limit');
const { AdminUser } = require('../../../backend/dist/models/AdminUser.js');
const { createAuthToken } = require('../auth/token');
const { hashPassword, verifyPassword } = require('../auth/password');
const {
  DISABLED_ADMIN_MESSAGE,
  FORBIDDEN_MESSAGE,
  requireAdmin,
} = require('../middleware/requireAdmin');

const router = express.Router();

const INVALID_CREDENTIALS_MESSAGE = 'Invalid admin email or password.';
const MIN_PASSWORD_LENGTH = 8;

const DUMMY_PASSWORD_SALT = '00000000000000000000000000000000';
const DUMMY_PASSWORD_HASH = crypto
  .scryptSync('thesis-repository-timing-dummy-password', DUMMY_PASSWORD_SALT, 64)
  .toString('hex');

const LOGIN_RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
const DEFAULT_LOGIN_RATE_LIMIT_MAX = 10;
const LOGIN_RATE_LIMIT_MESSAGE = 'Too many login attempts. Please try again later.';

const resolveLoginRateLimitMax = () => {
  const configured = Number(
    process.env.LOGIN_RATE_LIMIT_MAX ||
      process.env.LOGIN_RATE_LIMIT ||
      DEFAULT_LOGIN_RATE_LIMIT_MAX
  );

  return Number.isInteger(configured) && configured > 0
    ? configured
    : DEFAULT_LOGIN_RATE_LIMIT_MAX;
};

const loginLimiter = rateLimit({
  windowMs: LOGIN_RATE_LIMIT_WINDOW_MS,
  limit: resolveLoginRateLimitMax(),
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: LOGIN_RATE_LIMIT_MESSAGE },
});

const readIdentifier = (body) => {
  if (typeof body !== 'object' || body === null) {
    return '';
  }

  if (typeof body.email === 'string' && body.email.trim().length > 0) {
    return body.email.trim();
  }

  return '';
};

const toAuthUser = (admin) => ({
  id: String(admin._id),
  name: admin.name,
  email: admin.email,
  role: admin.role,
});

router.post('/login', loginLimiter, async (req, res, next) => {
  try {
    const identifier = readIdentifier(req.body);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!identifier || !password) {
      return res.status(401).json({ message: INVALID_CREDENTIALS_MESSAGE });
    }

    const admin = await AdminUser.findOne({ email: identifier.toLowerCase() }).exec();

    if (!admin) {
      verifyPassword(password, DUMMY_PASSWORD_HASH, DUMMY_PASSWORD_SALT);
      return res.status(401).json({ message: INVALID_CREDENTIALS_MESSAGE });
    }

    if (!admin.isActive) {
      return res.status(403).json({ message: DISABLED_ADMIN_MESSAGE });
    }

    if (!verifyPassword(password, admin.passwordHash, admin.passwordSalt)) {
      return res.status(401).json({ message: INVALID_CREDENTIALS_MESSAGE });
    }

    return res.status(200).json({
      token: createAuthToken(admin),
      user: toAuthUser(admin),
    });
  } catch (error) {
    return next(error);
  }
});

router.get('/me', requireAdmin, (req, res) => {
  return res.status(200).json({ user: req.authUser });
});

router.put('/password', requireAdmin, async (req, res, next) => {
  try {
    const currentPassword =
      typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

    if (!currentPassword) {
      return res.status(400).json({ message: 'Current password is required.' });
    }

    if (newPassword.length < MIN_PASSWORD_LENGTH) {
      return res
        .status(400)
        .json({ message: `New password must be at least ${MIN_PASSWORD_LENGTH} characters.` });
    }

    const admin = await AdminUser.findById(req.authUser.id).exec();

    if (!admin) {
      return res.status(403).json({ message: FORBIDDEN_MESSAGE });
    }

    if (!admin.isActive) {
      return res.status(403).json({ message: DISABLED_ADMIN_MESSAGE });
    }

    if (!verifyPassword(currentPassword, admin.passwordHash, admin.passwordSalt)) {
      return res.status(401).json({
        code: 'INVALID_CURRENT_PASSWORD',
        message: 'Current password is incorrect.',
      });
    }

    const { passwordHash, passwordSalt } = hashPassword(newPassword);
    admin.passwordHash = passwordHash;
    admin.passwordSalt = passwordSalt;
    admin.tokenVersion = Number(admin.tokenVersion ?? 0) + 1;
    await admin.save();

    return res.status(200).json({ message: 'Admin password updated successfully.' });
  } catch (error) {
    return next(error);
  }
});

module.exports = router;
