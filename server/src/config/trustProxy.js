/**
 * Author: Jezreel M. Onos
 * Date: December 1, 2026
 * Assignment Title: CSAPPD1 Final Project - Thesis Repository Search Engine
 */

// Verified against the live production Render deployment on December 2, 2026:
// X-Forwarded-For carried three hops (real client, Cloudflare edge, Render internal),
// so three trusted hops resolve req.ip to the first untrusted address (the real client
// IP when 3 proxy hops precede the app).
const DEFAULT_TRUST_PROXY_HOPS = 3;

const TRUST_ALL_PROXIES_ERROR =
  'Invalid TRUST_PROXY="true": trusting all proxies allows X-Forwarded-For spoofing. ' +
  'Specify an explicit hop count (e.g., 3) or trusted subnet.';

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
