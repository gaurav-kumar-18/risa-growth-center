# CampusFest Growth Center & Strategy — RISA Labs Growth APM Assignment

**Candidate:** Gaurav Kumar  
**Chosen Track:** Challenge A — Attendee Growth  
**Target Tier-1 City:** Bengaluru  
**Live Product Demo (Vercel):** [https://risa-growth-center-theta.vercel.app?_vercel_share=VCV0xmBjv4t3e5OXacS5OrZBHyirHANf](https://risa-growth-center-theta.vercel.app?_vercel_share=VCV0xmBjv4t3e5OXacS5OrZBHyirHANf)  

---

## 1. Repository & Submission Contents

1. **Three-Slide Strategy Deck (PDF):** [`Gaurav_Kumar_RISA_Growth_APM_Strategy.pdf`](./Gaurav_Kumar_RISA_Growth_APM_Strategy.pdf)
   - **Slide 1:** Quantitative target model (Bengaluru TAM, cleaned baseline, 2,850 Base Case / 3,600 Stretch Target under a 4,000-person venue capacity cap).
   - **Slide 2:** 5 ranked strategies scored via Weighted RICE-C with explicit *Double Down* vs. *Cap/Reject* decisions.
   - **Slide 3:** Experimentation matrix with leading signals, Scale/Change/Stop thresholds, and Growth Center feedback loops.
2. **Working Growth Center Application (`risa-growth-center/`):**
   - **Live URL:** [CampusFest Growth Center on Vercel](https://risa-growth-center-theta.vercel.app?_vercel_share=VCV0xmBjv4t3e5OXacS5OrZBHyirHANf)
   - `Attendee Dataset.xlsx` & `Sponsor Dataset.xlsx` — Original RISA Labs source workbooks stored in the project directory (Challenge A selected; Challenge B kept for reference & boundary validation).
   - `build_data.py` — Parses `Attendee Dataset.xlsx` directly, applies all Read Me hygiene rules, and compiles `data.js`.
   - `server.py` — Optional zero-dependency local HTTP server with `POST /api/reload-excel` to rebuild `data.js` if `Attendee Dataset.xlsx` is updated.
   - `index.html` — Command center UI with live analytics, snapshot date slider, diagnostics, campaign/task ops, scenario simulator, and docked AI Copilot.
   - `data.js` — Compiled, deduplicated CampusFest 2025 Challenge A records (`window.CAMPUSFEST_DATA`).
   - `app.js` — Snapshot-safe aggregation engine (`<= asOfDate` with zero future leakage), live mutable overrides (`localStorage`), SVG charts, and task management.
   - `copilot.js` — Grounded AI Growth Analyst & Copilot (local live-calculation engine + optional Gemini 2.5 Flash API connector).
   - `styles.css` — Responsive SaaS command center styles.

---

## 2. Research, Data Hygiene & Reconciliation Calculations

Per the `Read me` and `Field guide` tabs in `Challenge A: Attendee Growth Dataset`:

| Metric / Rule | Raw Rows | Hygiene Rule Applied | Cleaned Final Value |
| --- | ---: | --- | ---: |
| **Marketing Spend** | 483 rows | Deduplicated 2 retry `activity_id`s (`AD-C03-0213`, `AD-C01-0228`); kept `-₹2,500` W15 credit | **₹2,74,000** |
| **Identified People** | 3,685 rows | Excluded `internal` (40), `staff` (10), `test` (10); kept `external` only (incl. 125 walk-ins) | **3,625** (vs. 3,600 goal) |
| **Registrations** | 2,840 rows | Filtered to `person_type == 'external'`; resolved latest `effective_at` per `registration_id` (removed 4 duplicate `history_id`s) | **2,800** (2,500 confirmed, 183 cancelled, 88 waitlisted, 29 interested) |
| **Unique Visitors** | 3,390 rows | Removed 20 duplicate `event_id`s, 40 non-external, 50 denied, 30 pending/unverified, and 725 Day-2 repeat scans | **2,050** (1,925 campaign + 125 walk-in; vs. 2,200 goal) |

### Key Diagnostic Findings From Historical Data
- **Paid Social (`C02`) & Creator Partners (`C03`) Over-Burn:** Consumed **55.5% of spend (₹1,52,000)** while delivering only **25.1% of visitors (515)** at **₹273.5** and **₹337.1 CAC/visitor** respectively, plus **160 nurture opt-outs** (70% of all 229 opt-outs).
- **Underfunded High-Intent Winners:** `C04` College Partnerships (**₹80.5 CAC**, **91.7% show rate**), `C05` Student Referrals (**₹69.1 CAC**, **85.9% show rate**), `C06` Organic Search (**₹71.8 CAC**), and `C01` Campus Ambassadors (**390 visitors** at **₹107.7 CAC**) drove 86%+ show rates.
- **Unredeemed Confirmed Seats:** 575 campaign-confirmed registrants did not attend (alongside 183 cancellations and 88 waitlisted leads), making T-24h WhatsApp RSVP + waitlist backfill a high-leverage bet.

---

## 3. Prioritization Framework (Weighted RICE-C)

Each strategy was scored out of 100 using:
$$\text{Score} = 0.35(\text{Incremental Visitor Impact}) + 0.30(\text{CAC Efficiency}) + 0.20(\text{Confidence from 2025 Data}) + 0.15(\text{10-Week Speed}) - \text{Overlap Penalty}$$

- **Double Down (#1–#3):** Campus Club Pods (`92`), Check-In-Gated Referrals (`87`), T-24h No-Show Rescue (`81`).
- **Cap & Narrow (#4):** Paid Social Retargeting-Only (`54`) — cut 68% spend to ₹30k cap.
- **Reject Upfront Cash (#5):** Macro Creator Shoutouts (`36`) — ₹0 upfront cash; ₹50/verified check-in bounty only.

---

## 4. Setup & Running Instructions

### Option A — Instant Local Open (Zero Dependencies)
Open `risa-growth-center/index.html` directly in Chrome, Edge, or Firefox (`file://` works natively because data is bundled in `data.js`).

### Option B — Local Web Server with Live Excel Reload (Recommended for Testing Changes)
```bash
cd risa-growth-center
python server.py
# Open http://127.0.0.1:8080
```
Clicking **Reload Excel** in the header re-parses `Attendee Dataset.xlsx` via `build_data.py` live and refreshes all analytics and Copilot grounding. (You can also run `python build_data.py` anytime offline, or deploy `risa-growth-center/` directly to Vercel/Netlify as a static site.)

### Testing the Dashboard & AI Copilot
1. **Snapshot Date Slider:** Drag the top date slider (e.g., to `2025-03-10`) to verify that targets switch to *Attendee launch plan* and no post-March-10 outcomes leak into earlier snapshots.
2. **Live Data Mutation:** Go to **Tab 4 (Data Editor & What-If)**, modify a campaign's spend or visitors (or add a new campaign), then ask the Copilot *"Which campaign has the worst CAC?"* or *"How are we tracking against our targets?"* to verify live recalculation.
3. **Insight-to-Action Workflow:** Click **"Propose Action Task"** or ask *"What if we shift ₹50,000 from Paid Social to College Partnerships?"*, then click **Confirm & Add Task** and verify it persists in **Tab 3 (Task Board)**.
4. **Missing Data & Follow-Ups:** Ask *"What was our sponsorship cash revenue from Beardo?"* or *"Did Paid Social cause incremental visitors?"* to test honest uncertainty boundaries.
5. **Reset Original Data:** Click **Reset Original Data** in the top bar at any time to restore the exact CampusFest 2025 historical baseline.

---

## 5. Tools Used & Known Limitations

- **Tools Used:** Python (`openpyxl`, `pymupdf`) for dataset verification and extraction; HTML5/CSS3/Vanilla ES6 + inline SVG for the zero-dependency Growth Center app; Google Chrome headless for PDF generation; optional Gemini 2.5 Flash REST endpoint for free-form LLM synthesis.
- **Known Limitations:**
  - **Observational Attribution:** Source records link registrations and check-ins to campaigns via `campaign_id`, which does not prove causal incrementality without randomized holdouts.
  - **Persistence Scope:** Edits and tasks persist in browser `localStorage` rather than a multi-user cloud database (sufficient for single-session or demo evaluation; easily backed by Supabase if multi-user sync is required).
  - **Linear CAC Simulator:** The What-If budget reallocation simulator assumes constant marginal CAC within moderate spend bands and does not model saturation curves beyond historical spend levels.
