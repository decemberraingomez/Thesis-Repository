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

      callback(null, allowedOrigins.has(normalizeOrigin(origin)));
    },
    allowedHeaders: ['Content-Type', 'Authorization'],
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  };
};

module.exports = {
  DEFAULT_ALLOWED_ORIGINS,
  buildCorsOptions,
  normalizeOrigin,
  parseAllowedOrigins,
};
