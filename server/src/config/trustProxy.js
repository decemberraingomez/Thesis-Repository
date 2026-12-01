/**
 * Author: Jezreel M. Onos
 * Date: December 1, 2026
 * Assignment Title: CSAPPD1 Final Project - Thesis Repository Search Engine
 */

const DEFAULT_TRUST_PROXY_HOPS = 1;

const resolveTrustProxy = (rawValue = process.env.TRUST_PROXY) => {
  if (rawValue === undefined || rawValue === null || rawValue === '') {
    return DEFAULT_TRUST_PROXY_HOPS;
  }

  const trimmed = String(rawValue).trim();

  if (trimmed === '') {
    return DEFAULT_TRUST_PROXY_HOPS;
  }

  return /^\d+$/.test(trimmed) ? Number(trimmed) : trimmed;
};

module.exports = {
  DEFAULT_TRUST_PROXY_HOPS,
  resolveTrustProxy,
};
