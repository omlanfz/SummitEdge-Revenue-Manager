# SummitEdge Revenue Manager — Project Context

> **Purpose of this document:** Hand this file to any AI assistant (or new developer)
> to instantly understand the full project — business logic, formulas, tech stack,
> and how to continue development.

---

## 1. Project Overview

**App Name:** SummitEdge Revenue Manager  
**Type:** Progressive Web App (PWA) — installable on Android and iOS  
**Tech Stack:** HTML5 · CSS3 (plain, no framework) · Vanilla JavaScript  
**Persistence:** localStorage (no backend, no database)  
**Currency API:** fawazahmed0 exchange API (free, no API key needed)

### Purpose
A professional commission and revenue calculator for SummitEdge Global.
It calculates weekly and monthly income for the company, its two shareholders
(Omlan and Maliha), and tracks per-agent profitability with penalty scenarios.

---

## 2. Business Model / Hierarchy

```
  Hamza (Foreign Client)
        ↓  pays USD
  Shareholders (Omlan & Maliha)
        ↓  pay BDT
  Multiple Agents
```

**Flow:**
1. Hamza pays shareholders for work done by agents (in USD).
2. Shareholders pay agents in BDT.
3. The USD received − USD equivalent paid = net company profit.
4. Profit is split between Omlan (35%) and Maliha (65%) — both percentages are adjustable.

---

## 3. Payment Model

### What Hamza Pays (USD)

| Item              | Default Value        |
|-------------------|----------------------|
| Per hour          | $3 USD               |
| Per appointment   | $10 USD              |
| Min target        | 6 appointments/week  |
| Penalty payout    | 75% of hourly        |

### What Shareholders Pay Agents (BDT) — defaults, overridable per-agent

| Item              | Default Value        |
|-------------------|----------------------|
| Per hour          | 150 BDT              |
| Per appointment   | 300 BDT              |
| Min target        | 8 appointments/week  |
| Penalty payout    | 50% of hourly        |

**Important:** All of the above are editable in the Settings tab.  
Every agent can also override: hourly rate, appointment rate, work hours, and min target.

---

## 4. Scenario Logic (CRITICAL)

The calculation engine uses three scenarios based on how many appointments an agent completed vs. the two targets.

### Scenario A — Meets BOTH Targets (appointments ≥ shareholder target)
- Hamza pays: **full** hourly + **full** appointment bonuses
- Agent receives: **full** hourly + **full** appointment bonuses
- *This yields normal profit margin*

### Scenario B — Meets Hamza Target but NOT Shareholder Target
- Condition: `hamzaTarget ≤ appointments < shareholderTarget`
- Hamza pays: **full** hourly (considers it success) + full appointment bonuses
- Agent receives: **reduced** hourly (penalty %) + **full** appointment bonuses
- *This creates extra profit for shareholders (agent is penalised, Hamza is not)*

### Scenario C — Fails BOTH Targets (appointments < Hamza target)
- Hamza pays: **reduced** hourly (Hamza penalty %) + appointment bonuses for completed
- Agent receives: **reduced** hourly (shareholder penalty %) + appointment bonuses for completed
- *Both sides are penalised; appointment bonuses always apply*

**Key rule across all scenarios:**  
Appointment bonuses are ALWAYS paid for the number of appointments actually completed.  
Only the hourly/base pay component is subject to penalty.

---

## 5. Calculation Formulas

### Per-Agent Weekly Calculation

```
# Inputs
hours        = agent.workHours ?? settings.workHoursPerWeek
appointments = agent.appointmentsCompleted
rateHour     = agent.rateHour  ?? settings.defaultAgentRateHour       (BDT)
rateAppt     = agent.rateAppt  ?? settings.defaultAgentRateAppointment (BDT)
hamzaTarget  = settings.hamzaTarget
shTarget     = agent.shareholderTarget ?? settings.shareholderTarget

# Flags
meetsHamzaTarget  = appointments >= hamzaTarget
meetsShTarget     = appointments >= shTarget

# Scenario
scenario = meetsShTarget ? 'A' : (meetsHamzaTarget ? 'B' : 'C')

# Revenue from Hamza (USD)
hamzaHourlyMultiplier = meetsHamzaTarget ? 1.0 : settings.hamzaPenaltyRate
hamzaHourlyRevenue   = hours * settings.hamzaRateHour * hamzaHourlyMultiplier
hamzaApptRevenue     = appointments * settings.hamzaRateAppointment
totalRevenue         = hamzaHourlyRevenue + hamzaApptRevenue

# Payout to Agent (BDT → USD)
agentHourlyMultiplier = meetsShTarget ? 1.0 : settings.shareholderPenaltyRate
agentHourlyCostBdt   = hours * rateHour * agentHourlyMultiplier
agentApptCostBdt     = appointments * rateAppt
totalCostBdt         = agentHourlyCostBdt + agentApptCostBdt
totalCostUsd         = totalCostBdt / exchangeRate

# Weekly profit
weeklyProfit  = totalRevenue - totalCostUsd

# Monthly projection
monthlyProfit = weeklyProfit * settings.monthlyWeeksMultiplier  (default 4.33)
```

### Company-Wide Totals

```
totalRevenue  = SUM(agentResults.totalRevenue)
totalCostBdt  = SUM(agentResults.totalCostBdt)
totalCostUsd  = SUM(agentResults.totalCostUsd)
weeklyProfit  = SUM(agentResults.weeklyProfit)
monthlyProfit = weeklyProfit * monthlyWeeksMultiplier

omlanWeekly   = weeklyProfit  * (omlanShare  / 100)
malihaWeekly  = weeklyProfit  * (malihaShare / 100)
omlanMonthly  = monthlyProfit * (omlanShare  / 100)
malihaMonthly = monthlyProfit * (malihaShare / 100)

# BDT equivalents
omlanWeeklyBdt   = omlanWeekly  * exchangeRate
malihaWeeklyBdt  = malihaWeekly * exchangeRate
omlanMonthlyBdt  = omlanMonthly * exchangeRate
malihaMonthlyBdt = malihaMonthly * exchangeRate
```

---

## 6. Calculation Examples

### Example: 2 Agents, rate = 110 BDT/USD

**Settings:**
- Hamza: $3/hr, $10/appt, target=6, penalty=75%
- Shareholder: 150 BDT/hr, 300 BDT/appt, target=8, penalty=50%
- Hours/week: 45
- Omlan: 35%, Maliha: 65%

**Agent 1 — 10 appointments (Scenario A)**
- Revenue: 45×$3 + 10×$10 = $135 + $100 = **$235**
- Cost: (45×150 + 10×300) / 110 = 9750/110 = **$88.64**
- Profit: $235 − $88.64 = **$146.36/wk**

**Agent 2 — 7 appointments (Scenario B)**
- Revenue: 45×$3 + 7×$10 = $135 + $70 = **$205** (Hamza pays full, ≥6)
- Cost: (45×150×0.5 + 7×300) / 110 = (3375+2100)/110 = **$49.77** (agent penalised)
- Profit: $205 − $49.77 = **$155.23/wk**

**Company Totals:**
- Total Revenue: $440/wk
- Total Cost (BDT): ৳15,225/wk
- Total Cost (USD): $138.41/wk
- Weekly Profit: **$301.59**
- Monthly Profit: $301.59 × 4.33 = **$1,305.88**
- Omlan (35%): $105.56/wk · $457.08/mo
- Maliha (65%): $196.03/wk · $848.80/mo

**Agent 3 — 3 appointments (Scenario C)**
- Revenue: 45×$3×0.75 + 3×$10 = $101.25 + $30 = **$131.25**
- Cost: (45×150×0.5 + 3×300) / 110 = (3375+900)/110 = **$38.86**
- Profit: $131.25 − $38.86 = **$92.39/wk**

---

## 7. Data Model / State Structure

```javascript
{
  settings: {
    hamzaRateHour:                3,      // USD
    hamzaRateAppointment:         10,     // USD
    hamzaTarget:                  6,      // appointments/week
    hamzaPenaltyRate:             0.75,   // stored as fraction (75%)

    defaultAgentRateHour:         150,    // BDT
    defaultAgentRateAppointment:  300,    // BDT
    shareholderTarget:            8,      // appointments/week
    shareholderPenaltyRate:       0.50,   // stored as fraction (50%)

    workHoursPerWeek:             45,
    omlanShare:                   35,     // percentage integer
    malihaShare:                  65,     // always 100 - omlanShare

    exchangeRate:                 110,    // BDT per USD (fallback)
    exchangeRateMode:             'auto', // 'auto' | 'manual'
    monthlyWeeksMultiplier:       4.33,
  },
  agents: [
    {
      id:                     'ag_...',
      name:                   'Agent Name',
      appointmentsCompleted:  7,
      rateHour:               null,   // null = use settings.defaultAgentRateHour
      rateAppt:               null,   // null = use settings.defaultAgentRateAppointment
      workHours:              null,   // null = use settings.workHoursPerWeek
      shareholderTarget:      null,   // null = use settings.shareholderTarget
    }
  ],
  theme: 'dark',  // 'dark' | 'light'
}
```

All data stored under localStorage key: `summitedge_v1`

---

## 8. File / Folder Structure

```
the-revenue-manager/
├── index.html               Main single-page application
├── manifest.json            PWA manifest
├── service-worker.js        Offline caching service worker
├── vercel.json              Vercel deployment config
├── PROJECT_CONTEXT.md       ← You are here
│
├── css/
│   └── style.css            All styles (CSS custom properties, mobile-first)
│
├── js/
│   ├── calculations.js      Pure business logic (no DOM, no side effects)
│   ├── storage.js           localStorage read/write + default state
│   ├── currency.js          Live USD→BDT exchange rate fetch + cache
│   └── app.js               Main controller: UI rendering, events, navigation
│
└── icons/
    ├── icon.svg             App icon (SVG, used in manifest + HTML)
    ├── icon-maskable.svg    Maskable variant for Android adaptive icons
    └── generate-icons.html  Open in browser to generate & download PNG icons
```

---

## 9. Currency API

**Primary:**  
`https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json`

**Fallback:**  
`https://latest.currency-api.pages.dev/v1/currencies/usd.json`

**Response shape:**
```json
{
  "date": "2025-05-07",
  "usd": {
    "bdt": 109.87,
    ...
  }
}
```

**Caching strategy:**
- Cached in localStorage under keys `se_rate` and `se_rate_ts`
- TTL: 6 hours
- Falls back to cached (even stale) on network failure
- Falls back to `110` hardcoded if no cache exists

---

## 10. PWA Setup

### What makes it a PWA:
1. **manifest.json** — app name, icons, theme colours, standalone display
2. **service-worker.js** — caches app shell for offline use
3. **Meta tags** — `apple-mobile-web-app-capable`, `theme-color`, `viewport`
4. **HTTPS required** — service workers only register on HTTPS (Vercel provides this)

### Install to Home Screen
- **Android (Chrome):** Browser shows "Add to Home Screen" prompt or use the ⋮ menu
- **iOS (Safari):** Tap the Share button → "Add to Home Screen"
- **Desktop (Chrome/Edge):** Install icon appears in the address bar

### Offline Support
After first load, the full app works offline — all JS, CSS, HTML are cached.
Only the live exchange rate requires connectivity (falls back to cached rate).

### Generating PNG Icons (optional, for older iOS)
1. Open `icons/generate-icons.html` in any browser
2. Click the download buttons to save `icon-192.png`, `icon-512.png`, `apple-touch-icon.png`
3. Place the PNGs in the `icons/` folder
4. Update `manifest.json` to add PNG entries alongside the SVG

---

## 11. Deployment Instructions

### Vercel (Recommended — free, HTTPS, fast CDN)

```bash
# Install Vercel CLI (one-time)
npm i -g vercel

# From the project folder
cd the-revenue-manager
vercel

# Follow prompts: link to project, deploy to production
vercel --prod
```

Or connect the GitHub repo in the Vercel dashboard for automatic deployments.

### GitHub Pages

1. Push to a GitHub repo
2. Go to repo Settings → Pages
3. Source: Deploy from branch → `main` → `/ (root)`
4. Your app will be at `https://<username>.github.io/<repo-name>/`

**Note:** GitHub Pages does not support server-side rewrites.
Since this app has no client-side routing, it works fine.

### Local Development

```bash
# Option A: Python (usually pre-installed)
python -m http.server 8080

# Option B: Node.js
npx serve .

# Option C: VS Code
Install "Live Server" extension, right-click index.html → "Open with Live Server"
```

Open `http://localhost:8080` in your browser.

---

## 12. GitHub Deployment Workflow (.github/workflows/deploy.yml)

```yaml
name: Deploy to GitHub Pages

on:
  push:
    branches: [main]

permissions:
  contents: read
  pages: write
  id-token: write

jobs:
  deploy:
    runs-on: ubuntu-latest
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}
    steps:
      - uses: actions/checkout@v4
      - uses: actions/configure-pages@v4
      - uses: actions/upload-pages-artifact@v3
        with:
          path: '.'
      - id: deployment
        uses: actions/deploy-pages@v4
```

---

## 13. How Calculations Module Works

`js/calculations.js` exports `AppCalculations` with:

| Function | Description |
|----------|-------------|
| `calculateAgent(agent, settings, rate)` | Returns full breakdown for one agent for one week |
| `calculateTotals(agents, settings, rate)` | Returns aggregated totals + per-agent results |
| `fUSD(amount)` | Formats to `$1,234.56` |
| `fBDT(amount)` | Formats to `৳1,234` |
| `fNum(n, decimals)` | Formats to fixed decimal string |

These are **pure functions** — no DOM access, no side effects. Safe to test in isolation.

---

## 14. Important Assumptions

1. **Week = the current working week** — the app calculates based on `appointmentsCompleted`
   which the user enters manually. There is no date-based week tracking.
2. **Monthly = weekly × 4.33** — not calendar-month-based.
3. **Exchange rate** — the BDT/USD rate changes daily. The app fetches it automatically
   but users can override it for predictability.
4. **All agents work the same week** — there's no per-agent date tracking; all agents
   are assumed to be in the same reporting period.
5. **Negative profit is possible** — if the agent payout (converted to USD) exceeds
   what Hamza pays, the agent card and dashboard show red negative values.

---

## 15. Future Scalability Ideas

- **Multi-week / historical tracking** — store weekly snapshots keyed by ISO week
- **CSV/Excel export** — `Blob` download of current data
- **Multiple clients** — add a "client" layer above shareholders
- **Agent login** — each agent sees only their own stats
- **Notifications** — PWA push notifications for weekly report reminders
- **Charts** — Chart.js or lightweight canvas bar/line charts
- **Hamza currency** — currently assumes Hamza always pays in USD; could add JPY, GBP etc.
- **Cloud sync** — replace localStorage with Supabase or Firebase for multi-device sync
- **Print/PDF reports** — CSS `@media print` styled reports

---

## 16. Key Files to Edit for Common Changes

| Change | File | Where |
|--------|------|--------|
| Change default rates | `js/storage.js` | `DEFAULTS.settings` |
| Add a new calculation | `js/calculations.js` | `calculateAgent()` |
| Change dashboard layout | `index.html` | `#section-dashboard` |
| Add a new form field | `index.html` + `js/app.js` | modal form + `onAgentFormSubmit()` |
| Add new settings option | `index.html` + `js/app.js` | settings section + `onSettingChange()` |
| Change colour scheme | `css/style.css` | `:root` CSS variables |
| Add a new tab/page | `index.html` + `js/app.js` | nav button + section + `switchTab()` |

---

## 17. Tech Decisions & Rationale

| Decision | Reason |
|----------|--------|
| No framework (React/Vue) | Keeps bundle to ~0 KB overhead; loads instantly on mobile |
| No CSS framework | Avoids Tailwind/Bootstrap bloat; full control over every pixel |
| IIFE module pattern | Works without build tools or bundlers; script-tag loading |
| SVG icons in manifest | Works in Chrome/Edge/Firefox PWA; no binary assets needed |
| fawazahmed0 currency API | Free, no API key, no rate limits, reliable CDN |
| localStorage only | Simple, private, offline-friendly; no server needed |
| CSS custom properties | Easy dark/light theme; one toggle changes everything |

---

*Generated: 2026-05-07 | SummitEdge Global*
