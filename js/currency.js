/**
 * SummitEdge Revenue Manager — Currency Manager
 *
 * Fetches live USD → BDT rate from a free, key-less API.
 * Falls back gracefully to cached or manual override rate.
 *
 * API: https://github.com/fawazahmed0/exchange-api (free, no key)
 */

const AppCurrency = (() => {
  'use strict';

  const PRIMARY_URL  = 'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json';
  const FALLBACK_URL = 'https://latest.currency-api.pages.dev/v1/currencies/usd.json';
  const CACHE_KEY_RATE  = 'se_rate';
  const CACHE_KEY_TIME  = 'se_rate_ts';
  const CACHE_TTL       = 6 * 60 * 60 * 1000; // 6 hours
  const FALLBACK_RATE   = 110;

  /**
   * Returns the current exchange rate based on mode.
   * @param {'auto'|'manual'} mode
   * @param {number} manualRate - used when mode === 'manual'
   * @returns {Promise<number>}
   */
  async function getRate(mode, manualRate) {
    if (mode === 'manual') {
      return Number(manualRate) > 0 ? Number(manualRate) : FALLBACK_RATE;
    }
    return _fetchOrCache();
  }

  /** Synchronous: returns best available rate without fetching */
  function getCachedRate() {
    const stored = localStorage.getItem(CACHE_KEY_RATE);
    return stored ? Number(stored) : FALLBACK_RATE;
  }

  /** Human-readable age of the cached rate (e.g. "4h ago") */
  function getCacheAge() {
    const ts = localStorage.getItem(CACHE_KEY_TIME);
    if (!ts) return 'never';
    const ms = Date.now() - Number(ts);
    const m  = Math.floor(ms / 60000);
    if (m < 60)  return `${m}m ago`;
    const h  = Math.floor(m  / 60);
    if (h < 24)  return `${h}h ago`;
    return `${Math.floor(h / 24)}d ago`;
  }

  // ── Private ─────────────────────────────────────────────────────────────────

  async function _fetchOrCache() {
    const cached = localStorage.getItem(CACHE_KEY_RATE);
    const ts     = localStorage.getItem(CACHE_KEY_TIME);
    const fresh  = cached && ts && (Date.now() - Number(ts)) < CACHE_TTL;

    if (fresh) return Number(cached);

    const rate = await _fetchLive();
    if (rate) {
      localStorage.setItem(CACHE_KEY_RATE, String(rate));
      localStorage.setItem(CACHE_KEY_TIME, String(Date.now()));
      return rate;
    }

    // Return stale cache or fallback
    return cached ? Number(cached) : FALLBACK_RATE;
  }

  async function _fetchLive() {
    const timeout = 6000;
    for (const url of [PRIMARY_URL, FALLBACK_URL]) {
      try {
        const ctrl = new AbortController();
        const tid  = setTimeout(() => ctrl.abort(), timeout);
        const res  = await fetch(url, { signal: ctrl.signal });
        clearTimeout(tid);
        if (!res.ok) continue;
        const data = await res.json();
        const rate = data?.usd?.bdt;
        if (rate && !isNaN(rate) && rate > 0) return Number(rate);
      } catch {
        // try next URL
      }
    }
    return null;
  }

  return { getRate, getCachedRate, getCacheAge, FALLBACK_RATE };
})();
