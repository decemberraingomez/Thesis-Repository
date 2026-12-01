/**
 * Author: Jezreel M. Onos
 * Date: November 30, 2026
 * Assignment Title: CSAPPD1 Final Project - Thesis Repository Search Engine
 */

const DEFAULT_ALLOWED_ORIGINS = [
  'http://localhost:4200',
  'http://127.0.0.1:4200',
  'https://thesis-repository.vercel.app',
];

const PREVIEW_ORIGIN =
  /^https:\/\/thesis-repository(-[a-z0-9-]+)?-rainicie\.vercel\.app$/;

const normalizeOrigin = (value) => {
  if (typeof value !== 'string') {
    return '';
  }

  return value.trim().replace(/\/+$/, '').toLowerCase();
};

const parseAllowedOrigins = (rawValue = process.env.ALLOWED_ORIGINS) => {
  const configured = typeof rawValue === 'string'
    ? rawValue
        .split(',')
        .map(normalizeOrigin)
        .filter((origin) => origin.length > 0)
    : [];

  const origins = configured.length > 0 ? configured : DEFAULT_ALLOWED_ORIGINS.map(normalizeOrigin);

  return new Set(origins);
};

const buildCorsOptions = (rawValue = process.env.ALLOWED_ORIGINS) => {
  const allowedOrigins = parseAllowedOrigins(rawValue);

  return {
    origin(origin, callback) {
      if (!origin) {
        callback(null, true);
        return;
      }

      const normalized = normalizeOrigin(origin);

      callback(null, allowedOrigins.has(normalized) || PREVIEW_ORIGIN.test(normalized));
    },
    allowedHeaders: ['Content-Type', 'Authorization'],
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  };
};

module.exports = {
  DEFAULT_ALLOWED_ORIGINS,
  PREVIEW_ORIGIN,
  buildCorsOptions,
  normalizeOrigin,
  parseAllowedOrigins,
};
