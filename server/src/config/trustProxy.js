/**
 * Author: Jezreel M. Onos
 * Date: December 1, 2026
 * Assignment Title: CSAPPD1 Final Project - Thesis Repository Search Engine
 */

const DEFAULT_TRUST_PROXY_HOPS = 1;

const TRUST_ALL_PROXIES_ERROR =
  'Invalid TRUST_PROXY="true": trusting all proxies allows X-Forwarded-For spoofing. ' +
  'Specify an explicit hop count (e.g., 1) or trusted subnet.';

const resolveTrustProxy = (rawValue = process.env.TRUST_PROXY) => {
  if (rawValue === undefined || rawValue === null) {
    return DEFAULT_TRUST_PROXY_HOPS;
  }

  const trimmed = String(rawValue).trim();

  if (trimmed === '') {
    return DEFAULT_TRUST_PROXY_HOPS;
  }

  const normalized = trimmed.toLowerCase();

  if (normalized === 'false') {
    return 0;
  }

  if (normalized === 'true') {
    throw new Error(TRUST_ALL_PROXIES_ERROR);
  }

  return /^\d+$/.test(trimmed) ? Number(trimmed) : trimmed;
};

module.exports = {
  DEFAULT_TRUST_PROXY_HOPS,
  resolveTrustProxy,
};
