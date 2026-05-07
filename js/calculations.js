/**
 * SummitEdge Revenue Manager — Calculation Engine
 *
 * All business logic for:
 *   - Agent-level revenue from Hamza (USD)
 *   - Agent payouts in BDT → USD
 *   - Net profit per agent
 *   - Company-wide totals
 *   - Shareholder income splits
 *
 * Scenario Logic:
 *   A — Agent meets BOTH targets (shareholder ≥ target):
 *       Hamza pays full hourly + bonuses; agent gets full hourly + bonuses.
 *   B — Agent meets Hamza target but NOT shareholder target:
 *       Hamza pays full; agent gets REDUCED hourly (penalty %) + full bonuses.
 *   C — Agent fails BOTH targets (< Hamza target):
 *       Hamza pays REDUCED hourly (penalty %); agent gets REDUCED hourly + bonuses.
 *   In all scenarios, appointment bonuses are always paid for appointments completed.
 */

const AppCalculations = (() => {
  'use strict';

  /**
   * Calculate weekly metrics for one agent.
   * @param {Object} agent     - Agent record from state.agents
   * @param {Object} settings  - Global settings object
   * @param {number} rate      - Live USD→BDT exchange rate
   * @returns {Object}         - Full breakdown of revenue, costs, profit, scenario
   */
  function calculateAgent(agent, settings, rate) {
    const exchangeRate = rate > 0 ? rate : 110;

    // Resolve per-agent overrides vs global defaults
    const hours        = (agent.workHours != null && agent.workHours > 0)
                           ? Number(agent.workHours)
                           : Number(settings.workHoursPerWeek);

    const appointments = Math.max(0, Number(agent.appointmentsCompleted) || 0);

    const rateHour     = (agent.rateHour != null && agent.rateHour !== '')
                           ? Number(agent.rateHour)
                           : Number(settings.defaultAgentRateHour);

    const rateAppt     = (agent.rateAppt != null && agent.rateAppt !== '')
                           ? Number(agent.rateAppt)
                           : Number(settings.defaultAgentRateAppointment);

    const hamzaTarget        = Number(settings.hamzaTarget);
    const shareholderTarget  = (agent.shareholderTarget != null && agent.shareholderTarget !== '')
                                  ? Number(agent.shareholderTarget)
                                  : Number(settings.shareholderTarget);

    // ── Target flags ──────────────────────────────────────────────────────────
    const meetsHamzaTarget       = appointments >= hamzaTarget;
    const meetsShareholderTarget = appointments >= shareholderTarget;

    // Scenario classification
    const scenario = meetsShareholderTarget ? 'A'
                   : meetsHamzaTarget       ? 'B'
                   :                          'C';

    // ── Revenue from Hamza (USD) ───────────────────────────────────────────────
    // Hourly: full if meets Hamza target, otherwise penalised
    const hamzaHourlyMultiplier  = meetsHamzaTarget ? 1 : Number(settings.hamzaPenaltyRate);
    const hamzaHourlyRevenue     = hours * Number(settings.hamzaRateHour) * hamzaHourlyMultiplier;
    // Appointment bonuses: always paid for actual appointments completed
    const hamzaApptRevenue       = appointments * Number(settings.hamzaRateAppointment);
    const totalRevenue           = hamzaHourlyRevenue + hamzaApptRevenue;

    // ── Payout to Agent (BDT → USD) ───────────────────────────────────────────
    // Hourly: full if meets shareholder target, otherwise penalised
    const agentHourlyMultiplier  = meetsShareholderTarget ? 1 : Number(settings.shareholderPenaltyRate);
    const agentHourlyCostBdt     = hours * rateHour * agentHourlyMultiplier;
    // Appointment bonuses: always paid for actual appointments completed
    const agentApptCostBdt       = appointments * rateAppt;
    const totalCostBdt           = agentHourlyCostBdt + agentApptCostBdt;
    const totalCostUsd           = totalCostBdt / exchangeRate;

    // ── Profit ────────────────────────────────────────────────────────────────
    const weeklyProfit  = totalRevenue - totalCostUsd;
    const monthlyProfit = weeklyProfit * Number(settings.monthlyWeeksMultiplier);

    return {
      agentId:   agent.id,
      agentName: agent.name,
      hours,
      appointments,
      scenario,
      meetsHamzaTarget,
      meetsShareholderTarget,
      hamzaTarget,
      shareholderTarget,
      // Revenue
      hamzaHourlyRevenue,
      hamzaApptRevenue,
      totalRevenue,
      // Cost
      agentHourlyCostBdt,
      agentApptCostBdt,
      totalCostBdt,
      totalCostUsd,
      // Profit
      weeklyProfit,
      monthlyProfit,
      // Rates used (for display)
      rateHour,
      rateAppt,
    };
  }

  /**
   * Calculate totals across ALL agents.
   * @param {Array}  agents   - Array of agent records
   * @param {Object} settings - Global settings
   * @param {number} rate     - Live USD→BDT exchange rate
   * @returns {Object}        - Aggregated metrics + per-agent results
   */
  function calculateTotals(agents, settings, rate) {
    if (!agents || agents.length === 0) {
      return _emptyTotals(settings, rate);
    }

    const exchangeRate   = rate > 0 ? rate : 110;
    const agentResults   = agents.map(a => calculateAgent(a, settings, rate));

    const totalRevenue   = _sum(agentResults, 'totalRevenue');
    const totalCostBdt   = _sum(agentResults, 'totalCostBdt');
    const totalCostUsd   = _sum(agentResults, 'totalCostUsd');
    const weeklyProfit   = _sum(agentResults, 'weeklyProfit');
    const monthlyProfit  = weeklyProfit * Number(settings.monthlyWeeksMultiplier);

    const omlanPct       = Number(settings.omlanShare) / 100;
    const malihaPct      = Number(settings.malihaShare) / 100;

    const omlanWeekly    = weeklyProfit  * omlanPct;
    const malihaWeekly   = weeklyProfit  * malihaPct;
    const omlanMonthly   = monthlyProfit * omlanPct;
    const malihaMonthly  = monthlyProfit * malihaPct;

    return {
      agentResults,
      agentCount:      agents.length,
      totalRevenue,
      totalCostBdt,
      totalCostUsd,
      weeklyProfit,
      monthlyProfit,
      omlanWeekly,
      omlanMonthly,
      omlanWeeklyBdt:  omlanWeekly  * exchangeRate,
      omlanMonthlyBdt: omlanMonthly * exchangeRate,
      malihaWeekly,
      malihaMonthly,
      malihaWeeklyBdt:  malihaWeekly  * exchangeRate,
      malihaMonthlyBdt: malihaMonthly * exchangeRate,
    };
  }

  // ── Formatting helpers ─────────────────────────────────────────────────────

  function fUSD(amount) {
    const sign = amount < 0 ? '-' : '';
    return sign + '$' + Math.abs(amount).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  function fBDT(amount) {
    const sign = amount < 0 ? '-' : '';
    return sign + '৳' + Math.abs(Math.round(amount)).toLocaleString('en-US');
  }

  function fNum(n, decimals = 2) {
    return Number(n).toFixed(decimals);
  }

  // ── Private helpers ────────────────────────────────────────────────────────

  function _sum(arr, key) {
    return arr.reduce((s, r) => s + (r[key] || 0), 0);
  }

  function _emptyTotals(settings, rate) {
    return {
      agentResults: [], agentCount: 0,
      totalRevenue: 0,  totalCostBdt: 0, totalCostUsd: 0,
      weeklyProfit: 0,  monthlyProfit: 0,
      omlanWeekly: 0,   omlanMonthly: 0,
      omlanWeeklyBdt: 0, omlanMonthlyBdt: 0,
      malihaWeekly: 0,  malihaMonthly: 0,
      malihaWeeklyBdt: 0, malihaMonthlyBdt: 0,
    };
  }

  return { calculateAgent, calculateTotals, fUSD, fBDT, fNum };
})();
