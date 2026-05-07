/**
 * SummitEdge Revenue Manager — Storage Manager
 * Handles all localStorage read/write and provides default application state.
 */

const AppStorage = (() => {
  'use strict';

  const KEY = 'summitedge_v1';

  // ── Default State ──────────────────────────────────────────────────────────
  const DEFAULTS = {
    settings: {
      // What Hamza (foreign client) pays shareholders
      hamzaRateHour:        3,     // USD per hour
      hamzaRateAppointment: 10,    // USD per appointment
      hamzaTarget:          6,     // min appointments/week → full Hamza hourly
      hamzaPenaltyRate:     0.75,  // fraction of hourly Hamza pays if target missed

      // What shareholders pay agents (defaults, overridable per-agent)
      defaultAgentRateHour:        150,  // BDT per hour
      defaultAgentRateAppointment: 300,  // BDT per appointment
      shareholderTarget:           8,    // min appointments/week → full agent hourly
      shareholderPenaltyRate:      0.50, // fraction of hourly paid to agent if target missed

      // Work hours
      workHoursPerWeek: 45,

      // Shareholder split
      omlanShare:  35,  // %
      malihaShare: 65,  // % — always 100 − omlan, stored for convenience

      // Currency
      exchangeRate:     110,    // BDT per USD (fallback / manual override)
      exchangeRateMode: 'auto', // 'auto' | 'manual'

      // Monthly projection
      monthlyWeeksMultiplier: 4.33,
    },
    agents: [],
    theme:  'light',
  };

  // ── Public API ─────────────────────────────────────────────────────────────

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return _clone(DEFAULTS);
      const parsed = JSON.parse(raw);
      // Deep-merge so new default keys appear for existing users
      return {
        settings: { ...DEFAULTS.settings, ...(parsed.settings || {}) },
        agents:   Array.isArray(parsed.agents) ? parsed.agents : [],
        theme:    parsed.theme || 'light',
      };
    } catch {
      return _clone(DEFAULTS);
    }
  }

  function save(state) {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch (e) {
      console.warn('AppStorage.save failed:', e);
    }
  }

  function generateId() {
    return 'ag_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
  }

  function reset() {
    localStorage.removeItem(KEY);
    return _clone(DEFAULTS);
  }

  function _clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  return { load, save, generateId, reset, DEFAULTS };
})();
