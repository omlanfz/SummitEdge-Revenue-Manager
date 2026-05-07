/**
 * SummitEdge Revenue Manager — Main Application Controller
 *
 * Orchestrates: Storage ↔ Calculations ↔ Currency ↔ UI rendering
 * Pattern: module IIFE, no build tools required.
 */

(function () {
  'use strict';

  // ═══════════════════════════════════════════════════════════════════
  //  STATE
  // ═══════════════════════════════════════════════════════════════════
  let state        = null;    // loaded from AppStorage
  let exchangeRate = 110;     // live or cached USD→BDT rate
  let totals       = null;    // latest AppCalculations.calculateTotals() result
  let currentTab   = 'dashboard';
  let editingAgentId = null;  // null = adding, string = editing

  // ═══════════════════════════════════════════════════════════════════
  //  BOOT
  // ═══════════════════════════════════════════════════════════════════
  async function init() {
    state = AppStorage.load();
    applyTheme(state.theme);
    buildUI();
    setupNavigation();
    setupGlobalListeners();

    // Non-blocking: fetch rate then re-render
    refreshRate().then(() => {
      recalculate();
      renderAll();
    });

    recalculate();
    renderAll();
    registerSW();
  }

  // ═══════════════════════════════════════════════════════════════════
  //  THEME
  // ═══════════════════════════════════════════════════════════════════
  function applyTheme(theme) {
    const t = theme || 'light';
    document.documentElement.setAttribute('data-theme', t);
    const btn = document.getElementById('theme-btn');
    if (btn) btn.innerHTML = (t === 'light') ? iconSun() : iconMoon();
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', t === 'light' ? '#f0f2f9' : '#0b0d18');
  }

  function toggleTheme() {
    state.theme = state.theme === 'light' ? 'dark' : 'light';
    applyTheme(state.theme);
    AppStorage.save(state);
  }

  // ═══════════════════════════════════════════════════════════════════
  //  EXCHANGE RATE
  // ═══════════════════════════════════════════════════════════════════
  async function refreshRate() {
    try {
      const rate = await AppCurrency.getRate(
        state.settings.exchangeRateMode,
        state.settings.exchangeRate
      );
      exchangeRate = rate;
      updateRateBadge(rate, false);
    } catch {
      exchangeRate = state.settings.exchangeRateMode === 'manual'
        ? Number(state.settings.exchangeRate)
        : AppCurrency.getCachedRate();
      updateRateBadge(exchangeRate, true);
    }
  }

  function updateRateBadge(rate, offline) {
    const badge = document.getElementById('rate-badge');
    if (badge) {
      badge.textContent = `1 USD = ৳${rate.toFixed(2)}${offline ? ' (cached)' : ''}`;
    }
  }

  // ═══════════════════════════════════════════════════════════════════
  //  CALCULATIONS
  // ═══════════════════════════════════════════════════════════════════
  function recalculate() {
    totals = AppCalculations.calculateTotals(state.agents, state.settings, exchangeRate);
  }

  // ═══════════════════════════════════════════════════════════════════
  //  NAVIGATION
  // ═══════════════════════════════════════════════════════════════════
  function setupNavigation() {
    document.querySelectorAll('[data-tab]').forEach(btn => {
      btn.addEventListener('click', e => switchTab(e.currentTarget.dataset.tab));
    });
  }

  function switchTab(tab) {
    currentTab = tab;
    document.querySelectorAll('.tab-section').forEach(s => s.classList.remove('active'));
    const el = document.getElementById('section-' + tab);
    if (el) el.classList.add('active');
    document.querySelectorAll('[data-tab]').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.tab === tab);
    });
    // Re-render current tab with fresh data
    if (tab === 'dashboard') renderDashboard();
    if (tab === 'agents')    renderAgentList();
    if (tab === 'settings')  renderSettings();
    if (tab === 'reports')   renderReports();
  }

  // ═══════════════════════════════════════════════════════════════════
  //  GLOBAL EVENT LISTENERS
  // ═══════════════════════════════════════════════════════════════════
  function setupGlobalListeners() {
    document.getElementById('theme-btn').addEventListener('click', toggleTheme);
    document.getElementById('rate-badge').addEventListener('click', onRateBadgeClick);
    document.getElementById('add-agent-btn').addEventListener('click', () => openAgentModal(null));

    // Close modals on overlay click
    document.getElementById('agent-modal').addEventListener('click', e => {
      if (e.target === e.currentTarget) closeAgentModal();
    });

    // Agent form submission
    document.getElementById('agent-form').addEventListener('submit', onAgentFormSubmit);

    // Confirm dialog
    document.getElementById('confirm-cancel').addEventListener('click', closeConfirm);
  }

  function onRateBadgeClick() {
    switchTab('settings');
    setTimeout(() => {
      document.getElementById('setting-exchangeRateMode')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 100);
  }

  // ═══════════════════════════════════════════════════════════════════
  //  RENDER ALL
  // ═══════════════════════════════════════════════════════════════════
  function renderAll() {
    renderDashboard();
    renderAgentList();
    renderSettings();
    renderReports();
    updateRateBadge(exchangeRate, state.settings.exchangeRateMode === 'manual');
  }

  // ═══════════════════════════════════════════════════════════════════
  //  DASHBOARD
  // ═══════════════════════════════════════════════════════════════════
  function renderDashboard() {
    const t = totals;
    const s = state.settings;
    const f = AppCalculations;

    // Summary cards
    setHTML('dash-revenue',   f.fUSD(t.totalRevenue));
    setHTML('dash-payout-usd', f.fUSD(t.totalCostUsd));
    setHTML('dash-payout-bdt', f.fBDT(t.totalCostBdt));
    setHTML('dash-profit-w',  f.fUSD(t.weeklyProfit));
    setHTML('dash-profit-m',  'Monthly: ' + f.fUSD(t.monthlyProfit));
    setHTML('dash-agents-count', state.agents.length);

    // Profit card colour
    const profitCard = document.getElementById('dash-profit-card');
    if (profitCard) {
      profitCard.className = 'summary-card ' + (t.weeklyProfit >= 0 ? 'sc-green' : 'sc-red');
    }

    // Shareholder
    setHTML('dash-omlan-weekly',    f.fUSD(t.omlanWeekly));
    setHTML('dash-omlan-monthly',   f.fUSD(t.omlanMonthly));
    setHTML('dash-omlan-bdt-w',     f.fBDT(t.omlanWeeklyBdt));
    setHTML('dash-omlan-bdt-m',     f.fBDT(t.omlanMonthlyBdt));
    setHTML('dash-maliha-weekly',   f.fUSD(t.malihaWeekly));
    setHTML('dash-maliha-monthly',  f.fUSD(t.malihaMonthly));
    setHTML('dash-maliha-bdt-w',    f.fBDT(t.malihaWeeklyBdt));
    setHTML('dash-maliha-bdt-m',    f.fBDT(t.malihaMonthlyBdt));

    // Update share percentages on avatar labels
    setHTML('dash-omlan-pct',  s.omlanShare  + '%');
    setHTML('dash-maliha-pct', s.malihaShare + '%');
  }

  // ═══════════════════════════════════════════════════════════════════
  //  AGENT LIST
  // ═══════════════════════════════════════════════════════════════════
  function renderAgentList() {
    if (currentTab !== 'agents') return; // only render when tab is visible (heavy HTML write)
    const container = document.getElementById('agent-list');
    if (!container) return;

    if (state.agents.length === 0) {
      container.innerHTML = `
        <div class="empty-state">
          <div class="empty-icon">👥</div>
          <div class="empty-title">No agents yet</div>
          <div class="empty-sub">Add your first agent to start calculating commissions</div>
          <button class="btn btn-primary" onclick="document.getElementById('add-agent-btn').click()">
            ${iconPlus()} Add Agent
          </button>
        </div>`;
      return;
    }

    const results = totals.agentResults;
    container.innerHTML = results.map(r => agentCardHTML(r)).join('');

    // Wire up edit/delete buttons
    container.querySelectorAll('[data-edit]').forEach(btn => {
      btn.addEventListener('click', () => openAgentModal(btn.dataset.edit));
    });
    container.querySelectorAll('[data-delete]').forEach(btn => {
      btn.addEventListener('click', () => confirmDeleteAgent(btn.dataset.delete));
    });
  }

  function agentCardHTML(r) {
    const profitClass = r.weeklyProfit >= 0 ? 'profit-positive' : 'profit-negative';
    const s = state.settings;
    return `
      <div class="agent-card">
        <div class="agent-card-top">
          <div class="agent-avatar">${r.agentName.charAt(0).toUpperCase()}</div>
          <div class="agent-info">
            <div class="agent-name">${esc(r.agentName)}</div>
            <div class="agent-meta">${r.hours}h/wk · ${r.appointments} appts · ${esc(r.rateHour)}৳/hr</div>
          </div>
          <span class="agent-badge badge-${r.scenario}">
            ${scenarioLabel(r)}
          </span>
        </div>

        <div class="agent-stats">
          <div class="agent-stat">
            <div class="agent-stat-label">Revenue</div>
            <div class="agent-stat-val">${AppCalculations.fUSD(r.totalRevenue)}</div>
          </div>
          <div class="agent-stat">
            <div class="agent-stat-label">Payout</div>
            <div class="agent-stat-val">${AppCalculations.fBDT(r.totalCostBdt)}</div>
          </div>
          <div class="agent-stat">
            <div class="agent-stat-label">Profit/wk</div>
            <div class="agent-stat-val ${profitClass}">${AppCalculations.fUSD(r.weeklyProfit)}</div>
          </div>
          <div class="agent-stat">
            <div class="agent-stat-label">Profit/mo</div>
            <div class="agent-stat-val ${profitClass}">${AppCalculations.fUSD(r.monthlyProfit)}</div>
          </div>
        </div>

        <div class="agent-card-actions">
          <button class="btn btn-ghost btn-sm" data-edit="${r.agentId}">
            ${iconEdit()} Edit
          </button>
          <button class="btn btn-danger btn-sm" data-delete="${r.agentId}">
            ${iconTrash()} Delete
          </button>
        </div>
      </div>`;
  }

  function scenarioLabel(r) {
    if (r.scenario === 'A') return 'A · Full Pay';
    if (r.scenario === 'B') return 'B · Partial';
    return 'C · Penalty';
  }

  // ═══════════════════════════════════════════════════════════════════
  //  AGENT MODAL (Add / Edit)
  // ═══════════════════════════════════════════════════════════════════
  function openAgentModal(agentId) {
    editingAgentId = agentId || null;
    const agent = agentId ? state.agents.find(a => a.id === agentId) : null;
    const s = state.settings;

    document.getElementById('modal-title').textContent = agent ? 'Edit Agent' : 'Add Agent';
    document.getElementById('field-name').value           = agent?.name               ?? '';
    document.getElementById('field-appointments').value   = agent?.appointmentsCompleted ?? '';
    document.getElementById('field-rateHour').value       = agent?.rateHour            ?? '';
    document.getElementById('field-rateAppt').value       = agent?.rateAppt            ?? '';
    document.getElementById('field-workHours').value      = agent?.workHours           ?? '';
    document.getElementById('field-shTarget').value       = agent?.shareholderTarget   ?? '';

    // Placeholder hints show current defaults
    document.getElementById('field-rateHour').placeholder   = `Default: ${s.defaultAgentRateHour} BDT`;
    document.getElementById('field-rateAppt').placeholder   = `Default: ${s.defaultAgentRateAppointment} BDT`;
    document.getElementById('field-workHours').placeholder  = `Default: ${s.workHoursPerWeek} hrs`;
    document.getElementById('field-shTarget').placeholder   = `Default: ${s.shareholderTarget} appts`;

    openModal('agent-modal');
    document.getElementById('field-name').focus();
  }

  function closeAgentModal() {
    closeModal('agent-modal');
    editingAgentId = null;
  }

  function onAgentFormSubmit(e) {
    e.preventDefault();

    const name = document.getElementById('field-name').value.trim();
    if (!name) { showToast('Agent name is required', 'error'); return; }

    const parseOpt = v => {
      const n = parseFloat(v);
      return (v === '' || isNaN(n)) ? null : n;
    };

    const appointments = Math.max(0, parseFloat(document.getElementById('field-appointments').value) || 0);
    const rateHour     = parseOpt(document.getElementById('field-rateHour').value);
    const rateAppt     = parseOpt(document.getElementById('field-rateAppt').value);
    const workHours    = parseOpt(document.getElementById('field-workHours').value);
    const shTarget     = parseOpt(document.getElementById('field-shTarget').value);

    if (editingAgentId) {
      const idx = state.agents.findIndex(a => a.id === editingAgentId);
      if (idx !== -1) {
        state.agents[idx] = {
          ...state.agents[idx],
          name, appointmentsCompleted: appointments,
          rateHour, rateAppt, workHours, shareholderTarget: shTarget,
        };
        showToast('Agent updated', 'success');
      }
    } else {
      state.agents.push({
        id: AppStorage.generateId(),
        name,
        appointmentsCompleted: appointments,
        rateHour, rateAppt, workHours, shareholderTarget: shTarget,
      });
      showToast('Agent added', 'success');
    }

    AppStorage.save(state);
    recalculate();
    closeAgentModal();
    switchTab('agents');
    renderDashboard();
    renderReports();
  }

  // ═══════════════════════════════════════════════════════════════════
  //  DELETE AGENT
  // ═══════════════════════════════════════════════════════════════════
  function confirmDeleteAgent(agentId) {
    const agent = state.agents.find(a => a.id === agentId);
    if (!agent) return;

    showConfirm(
      'Delete Agent',
      `Remove "${agent.name}" from the roster? This cannot be undone.`,
      () => {
        state.agents = state.agents.filter(a => a.id !== agentId);
        AppStorage.save(state);
        recalculate();
        renderAgentList();
        renderDashboard();
        renderReports();
        showToast('Agent removed', 'info');
      }
    );
  }

  // ═══════════════════════════════════════════════════════════════════
  //  SETTINGS
  // ═══════════════════════════════════════════════════════════════════
  function renderSettings() {
    if (currentTab !== 'settings') return; // only populate settings form when visible
    const s = state.settings;

    // Hamza rates
    setVal('setting-hamzaRateHour',        s.hamzaRateHour);
    setVal('setting-hamzaRateAppointment', s.hamzaRateAppointment);
    setVal('setting-hamzaTarget',          s.hamzaTarget);
    setVal('setting-hamzaPenaltyRate',     Math.round(s.hamzaPenaltyRate * 100));

    // Agent defaults
    setVal('setting-defaultAgentRateHour',        s.defaultAgentRateHour);
    setVal('setting-defaultAgentRateAppointment', s.defaultAgentRateAppointment);
    setVal('setting-shareholderTarget',           s.shareholderTarget);
    setVal('setting-shareholderPenaltyRate',      Math.round(s.shareholderPenaltyRate * 100));

    // Work hours
    setVal('setting-workHoursPerWeek', s.workHoursPerWeek);

    // Monthly multiplier
    setVal('setting-monthlyWeeksMultiplier', s.monthlyWeeksMultiplier);

    // Shareholder slider
    updateShareholderSlider(s.omlanShare);

    // Currency
    setVal('setting-exchangeRateMode', s.exchangeRateMode);
    setVal('setting-exchangeRate', s.exchangeRate);
    toggleManualRateField(s.exchangeRateMode);
    updateRateInfo();

    // Wire listeners on settings inputs (if not already wired)
    if (!document.getElementById('setting-hamzaRateHour')._wired) {
      wireSettingsListeners();
    }
  }

  function wireSettingsListeners() {
    const fields = [
      'setting-hamzaRateHour', 'setting-hamzaRateAppointment',
      'setting-hamzaTarget', 'setting-hamzaPenaltyRate',
      'setting-defaultAgentRateHour', 'setting-defaultAgentRateAppointment',
      'setting-shareholderTarget', 'setting-shareholderPenaltyRate',
      'setting-workHoursPerWeek', 'setting-monthlyWeeksMultiplier',
      'setting-exchangeRate',
    ];

    fields.forEach(id => {
      const el = document.getElementById(id);
      if (!el) return;
      el._wired = true;
      el.addEventListener('input', () => onSettingChange(id, el.value));
      el.addEventListener('change', () => onSettingChange(id, el.value));
    });

    // Exchange rate mode
    const modeEl = document.getElementById('setting-exchangeRateMode');
    if (modeEl) {
      modeEl._wired = true;
      modeEl.addEventListener('change', () => {
        state.settings.exchangeRateMode = modeEl.value;
        toggleManualRateField(modeEl.value);
        if (modeEl.value === 'auto') {
          refreshRate().then(() => { recalculate(); renderAll(); });
        } else {
          exchangeRate = Number(state.settings.exchangeRate) || 110;
          recalculate();
          renderAll();
        }
        AppStorage.save(state);
      });
    }

    // Shareholder slider
    const slider = document.getElementById('sh-slider');
    if (slider) {
      slider._wired = true;
      slider.addEventListener('input', () => {
        const v = Number(slider.value);
        state.settings.omlanShare  = v;
        state.settings.malihaShare = 100 - v;
        updateShareholderSlider(v);
        recalculate();
        renderDashboard();
        renderReports();
        AppStorage.save(state);
      });
    }

    // Reset button
    const resetBtn = document.getElementById('reset-settings-btn');
    if (resetBtn) {
      resetBtn._wired = true;
      resetBtn.addEventListener('click', () => {
        showConfirm('Reset Settings', 'Reset all settings to defaults? Agents will be kept.', () => {
          state.settings = JSON.parse(JSON.stringify(AppStorage.DEFAULTS.settings));
          AppStorage.save(state);
          exchangeRate = state.settings.exchangeRate;
          recalculate();
          renderAll();
          showToast('Settings reset to defaults', 'info');
        });
      });
    }
  }

  function onSettingChange(id, value) {
    const key = id.replace('setting-', '');
    let parsed = parseFloat(value);

    // Percentage fields stored as fraction
    if (id === 'setting-hamzaPenaltyRate' || id === 'setting-shareholderPenaltyRate') {
      state.settings[key] = (isNaN(parsed) ? 0 : Math.min(100, Math.max(0, parsed))) / 100;
    } else {
      if (!isNaN(parsed) && parsed >= 0) state.settings[key] = parsed;
    }

    // If manually setting exchange rate, update current rate
    if (id === 'setting-exchangeRate' && state.settings.exchangeRateMode === 'manual') {
      exchangeRate = Number(value) || 110;
    }

    AppStorage.save(state);
    recalculate();
    renderDashboard();
    renderReports();
    updateRateBadge(exchangeRate, state.settings.exchangeRateMode === 'manual');
  }

  function updateShareholderSlider(omlanPct) {
    const slider   = document.getElementById('sh-slider');
    const omlanEl  = document.getElementById('pct-omlan');
    const malihaEl = document.getElementById('pct-maliha');
    const pct = Number(omlanPct);

    if (slider)   { slider.value = pct; slider.style.setProperty('--val', pct + '%'); }
    if (omlanEl)  omlanEl.textContent  = pct + '%';
    if (malihaEl) malihaEl.textContent = (100 - pct) + '%';
  }

  function toggleManualRateField(mode) {
    const wrap = document.getElementById('manual-rate-wrap');
    if (wrap) wrap.style.display = mode === 'manual' ? 'block' : 'none';
  }

  function updateRateInfo() {
    const el = document.getElementById('rate-info-text');
    if (!el) return;
    const age = AppCurrency.getCacheAge();
    el.textContent = `Last fetched: ${age}`;
  }

  // ═══════════════════════════════════════════════════════════════════
  //  REPORTS
  // ═══════════════════════════════════════════════════════════════════
  function renderReports() {
    if (currentTab !== 'reports') return; // only render when tab is visible (table write)
    const container = document.getElementById('report-table-body');
    const footer    = document.getElementById('report-table-foot');
    if (!container) return;

    const t  = totals;
    const f  = AppCalculations;

    if (t.agentResults.length === 0) {
      container.innerHTML = `<tr><td colspan="9" class="text-center" style="padding:30px;color:var(--text-2)">No agents — add agents to see reports</td></tr>`;
      if (footer) footer.innerHTML = '';
      return;
    }

    container.innerHTML = t.agentResults.map(r => `
      <tr>
        <td><strong>${esc(r.agentName)}</strong></td>
        <td class="text-center">
          <span class="agent-badge badge-${r.scenario}">${r.scenario}</span>
        </td>
        <td class="text-right">${r.appointments}</td>
        <td class="text-right">${r.hours}h</td>
        <td class="text-right color-green">${f.fUSD(r.totalRevenue)}</td>
        <td class="text-right">${f.fBDT(r.totalCostBdt)}</td>
        <td class="text-right">${f.fUSD(r.totalCostUsd)}</td>
        <td class="text-right ${r.weeklyProfit >= 0 ? 'color-green' : 'color-red'}">${f.fUSD(r.weeklyProfit)}</td>
        <td class="text-right ${r.monthlyProfit >= 0 ? 'color-green' : 'color-red'}">${f.fUSD(r.monthlyProfit)}</td>
      </tr>`).join('');

    if (footer) {
      footer.innerHTML = `
        <tr>
          <td colspan="4"><strong>TOTAL (${t.agentCount} agents)</strong></td>
          <td class="text-right color-green"><strong>${f.fUSD(t.totalRevenue)}</strong></td>
          <td class="text-right"><strong>${f.fBDT(t.totalCostBdt)}</strong></td>
          <td class="text-right"><strong>${f.fUSD(t.totalCostUsd)}</strong></td>
          <td class="text-right ${t.weeklyProfit >= 0 ? 'color-green' : 'color-red'}"><strong>${f.fUSD(t.weeklyProfit)}</strong></td>
          <td class="text-right ${t.monthlyProfit >= 0 ? 'color-green' : 'color-red'}"><strong>${f.fUSD(t.monthlyProfit)}</strong></td>
        </tr>`;
    }

    // Update monthly projection card in reports
    setHTML('report-monthly-profit', f.fUSD(t.monthlyProfit));
    setHTML('report-omlan-monthly',  f.fUSD(t.omlanMonthly));
    setHTML('report-maliha-monthly', f.fUSD(t.malihaMonthly));
    setHTML('report-omlan-m-bdt',    f.fBDT(t.omlanMonthlyBdt));
    setHTML('report-maliha-m-bdt',   f.fBDT(t.malihaMonthlyBdt));
    setHTML('report-rate-used',      `1 USD = ৳${exchangeRate.toFixed(2)}`);
  }

  // ═══════════════════════════════════════════════════════════════════
  //  MODAL HELPERS
  // ═══════════════════════════════════════════════════════════════════
  function openModal(id) {
    document.getElementById(id)?.classList.add('open');
    document.body.style.overflow = 'hidden';
  }

  function closeModal(id) {
    document.getElementById(id)?.classList.remove('open');
    document.body.style.overflow = '';
  }

  // ═══════════════════════════════════════════════════════════════════
  //  CONFIRM DIALOG
  // ═══════════════════════════════════════════════════════════════════
  let _confirmCallback = null;

  function showConfirm(title, msg, onConfirm) {
    _confirmCallback = onConfirm;
    document.getElementById('confirm-title').textContent = title;
    document.getElementById('confirm-msg').textContent   = msg;
    document.getElementById('confirm-overlay').classList.add('open');
  }

  function closeConfirm() {
    _confirmCallback = null;
    document.getElementById('confirm-overlay').classList.remove('open');
  }

  // Wire up once after DOM ready
  function setupConfirmOk() {
    document.getElementById('confirm-ok').addEventListener('click', () => {
      if (_confirmCallback) { _confirmCallback(); }
      closeConfirm();
    });
  }

  // ═══════════════════════════════════════════════════════════════════
  //  TOAST
  // ═══════════════════════════════════════════════════════════════════
  function showToast(msg, type = 'info') {
    const container = document.getElementById('toast-container');
    const el = document.createElement('div');
    el.className = `toast toast-${type}`;
    const icons = { success: '✓', error: '✗', info: 'ℹ' };
    el.innerHTML = `<span>${icons[type] || '·'}</span> ${esc(msg)}`;
    container.appendChild(el);
    setTimeout(() => {
      el.classList.add('fade-out');
      setTimeout(() => el.remove(), 350);
    }, 2600);
  }

  // ═══════════════════════════════════════════════════════════════════
  //  SERVICE WORKER
  // ═══════════════════════════════════════════════════════════════════
  function registerSW() {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/service-worker.js')
        .catch(() => {}); // Silently fail if not served over HTTPS/localhost
    }
  }

  // ═══════════════════════════════════════════════════════════════════
  //  DOM HELPERS
  // ═══════════════════════════════════════════════════════════════════
  function setHTML(id, html) {
    const el = document.getElementById(id);
    if (el) el.innerHTML = html;
  }

  function setVal(id, val) {
    const el = document.getElementById(id);
    if (el) el.value = val ?? '';
  }

  function esc(str) {
    return String(str).replace(/[&<>"']/g, c => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
  }

  // ═══════════════════════════════════════════════════════════════════
  //  INLINE SVG ICONS
  // ═══════════════════════════════════════════════════════════════════
  function iconPlus() {
    return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>`;
  }
  function iconEdit() {
    return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>`;
  }
  function iconTrash() {
    return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>`;
  }
  function iconMoon() {
    return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>`;
  }
  function iconSun() {
    return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>`;
  }

  // ═══════════════════════════════════════════════════════════════════
  //  BUILD UI (static shell)
  // ═══════════════════════════════════════════════════════════════════
  function buildUI() {
    // Wire the confirm OK button now that DOM is ready
    setupConfirmOk();
    // Initial theme icon
    applyTheme(state.theme);
  }

  // ═══════════════════════════════════════════════════════════════════
  //  BOOT
  // ═══════════════════════════════════════════════════════════════════
  document.addEventListener('DOMContentLoaded', init);
})();
