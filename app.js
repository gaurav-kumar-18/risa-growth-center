(function () {
  const RAW = window.CAMPUSFEST_DATA;
  const STORAGE_KEY = 'risa_campusfest_growth_center_v1';

  // Generate exact date axis 2025-01-15 .. 2025-04-20
  function buildDates(startStr, endStr) {
    const res = [];
    let d = new Date(startStr + 'T00:00:00Z');
    const end = new Date(endStr + 'T00:00:00Z');
    while (d <= end) {
      res.push(d.toISOString().slice(0, 10));
      d.setUTCDate(d.getUTCDate() + 1);
    }
    return res;
  }

  const ALL_DATES = buildDates(RAW.event.history_start, RAW.event.history_end);

  const DEFAULT_TASKS = [
    { id: 'T1', title: 'Cut broad Paid Social ad sets; restrict C02 to LP retargeting', campaign: 'C02', owner: 'Arjun Verma', deadline: '2025-03-22', priority: 'High', status: 'In Progress', impact: 'Save ~₹45k & cut opt-outs' },
    { id: 'T2', title: 'Shift Creator Partners C03 to ₹50/check-in affiliate model', campaign: 'C03', owner: 'Nisha Rao', deadline: '2025-03-24', priority: 'High', status: 'To Do', impact: 'Eliminate ₹337 CAC burn' },
    { id: 'T3', title: 'Sign 4-person Squad Pass MOUs with 15 Bengaluru clubs', campaign: 'C04', owner: 'Meera Iyer', deadline: '2025-03-28', priority: 'High', status: 'In Progress', impact: '+325 incremental visitors' },
    { id: 'T4', title: 'Launch check-in-gated 2-friend referral fast-track pass', campaign: 'C05', owner: 'Dev Malhotra', deadline: '2025-03-30', priority: 'High', status: 'To Do', impact: '+275 visitors @ ≤₹75 CAC' },
    { id: 'T5', title: 'Deploy T-24h WhatsApp RSVP + Waitlist auto-fill wave', campaign: 'ALL', owner: 'Gaurav Kumar', deadline: '2025-04-10', priority: 'High', status: 'To Do', impact: '+225–320 rescued seats' },
    { id: 'T6', title: 'Reconcile W15 credit posting (-₹2,500) & duplicate IDs', campaign: 'C01', owner: 'Meera Iyer', deadline: '2025-04-16', priority: 'Low', status: 'Done', impact: 'Clean post-event audit' }
  ];

  function loadState() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
      if (saved && saved.tasks) return saved;
    } catch (_) {}
    return {
      dateIdx: ALL_DATES.length - 1,
      overrides: {},
      customCampaigns: [],
      tasks: JSON.parse(JSON.stringify(DEFAULT_TASKS)),
      geminiKey: ''
    };
  }

  const state = loadState();
  function saveState() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  function getISOWeekLabel(dateStr) {
    const d = new Date(dateStr + 'T00:00:00Z');
    const jan1 = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
    const dayOfYear = Math.floor((d - jan1) / 86400000);
    // Match Monday-based week index (%W) so W09 spend peak & W15 credit match axis labels
    const jan1Dow = (jan1.getUTCDay() + 6) % 7; // Mon=0
    const wk = Math.floor((dayOfYear + jan1Dow) / 7);
    return 'W' + String(wk).padStart(2, '0');
  }

  function computeSnapshot(asOfDate) {
    // 1. Active Target Plan as of asOfDate
    let activeTarget = RAW.targets[0];
    for (const t of RAW.targets) {
      if (t.effective_at <= asOfDate) activeTarget = t;
    }

    // 2. Initialize campaign buckets
    const allCamps = [...RAW.campaigns, ...state.customCampaigns];
    const campMap = {};
    for (const c of allCamps) {
      campMap[c.id] = {
        id: c.id,
        name: c.name,
        channel: c.channel,
        owner: c.owner,
        isCustom: !!c.isCustom,
        spend: c.baseSpend || 0,
        impressions: c.baseImpr || 0,
        clicks: c.baseClicks || 0,
        reach: 0,
        sessions: 0,
        regStarts: 0,
        extPeople: c.basePeople || 0,
        regs: c.baseRegs || 0,
        confirmed: c.baseRegs ? Math.round(c.baseRegs * 0.9) : 0,
        cancelled: 0,
        waitlisted: 0,
        interested: 0,
        visitors: c.baseVisitors || 0,
        visitorSet: new Set(),
        nurtureSent: 0,
        nurtureOpen: 0,
        nurtureClick: 0,
        optOuts: 0,
        statusOverride: 'AUTO'
      };
    }

    // Walk-ins bucket
    let walkinPeople = 0;
    const walkinVisitorSet = new Set();
    const globalVisitorSet = new Set();
    const weekly = {};

    // 3. Daily Marketing <= asOfDate
    for (const row of RAW.daily_dm) {
      if (row.date > asOfDate) continue;
      const b = campMap[row.campaign_id];
      if (b) {
        b.spend += row.spend;
        b.impressions += row.impressions;
        b.clicks += row.clicks;
        b.reach += row.reach;
        b.sessions += row.sessions;
        b.regStarts += row.reg_starts;
      }
      const wk = getISOWeekLabel(row.date);
      if (!weekly[wk]) weekly[wk] = { week: wk, spend: 0, impr: 0, clicks: 0, regStarts: 0 };
      weekly[wk].spend += row.spend;
      weekly[wk].impr += row.impressions;
      weekly[wk].clicks += row.clicks;
      weekly[wk].regStarts += row.reg_starts;
    }

    // 4. External People <= asOfDate
    for (const [dt, cid, cnt] of RAW.ext_people_daily) {
      if (dt > asOfDate) continue;
      if (cid === 'WALKIN') walkinPeople += cnt;
      else if (campMap[cid]) campMap[cid].extPeople += cnt;
    }

    // 5. External Registrations <= asOfDate
    for (const [dt, cid, cnt] of RAW.ext_regs_daily) {
      if (dt > asOfDate) continue;
      if (campMap[cid]) campMap[cid].regs += cnt;
    }

    // 6. Registration History <= asOfDate (latest version per reg_id)
    const latestRegStatus = {};
    for (const [rid, cid, effAt, status] of RAW.rh_compact) {
      if (effAt.slice(0, 10) > asOfDate) continue;
      latestRegStatus[rid] = { cid, status };
    }
    for (const info of Object.values(latestRegStatus)) {
      const b = campMap[info.cid];
      if (!b) continue;
      if (info.status === 'confirmed') b.confirmed += 1;
      else if (info.status === 'cancelled') b.cancelled += 1;
      else if (info.status === 'waitlisted') b.waitlisted += 1;
      else if (info.status === 'interested') b.interested += 1;
    }

    // 7. Verified External Admitted Check-ins <= asOfDate
    for (const [pid, cid, dt] of RAW.chk_compact) {
      if (dt > asOfDate) continue;
      globalVisitorSet.add(pid);
      if (cid === 'WALKIN') {
        walkinVisitorSet.add(pid);
      } else if (campMap[cid]) {
        campMap[cid].visitorSet.add(pid);
      }
    }
    for (const b of Object.values(campMap)) {
      if (!b.isCustom) b.visitors = b.visitorSet.size;
    }

    // 8. Engagement & Opt-outs <= asOfDate
    for (const [dt, cid, evType, cnt] of RAW.ie_daily) {
      if (dt > asOfDate) continue;
      const b = campMap[cid];
      if (!b) continue;
      if (evType === 'nurture_email_sent') b.nurtureSent += cnt;
      else if (evType === 'nurture_email_opened') b.nurtureOpen += cnt;
      else if (evType === 'nurture_email_clicked') b.nurtureClick += cnt;
      else if (evType === 'opted_out') b.optOuts += cnt;
    }

    // 9. Apply Live Overrides
    let extraGlobalVisitors = 0;
    for (const [cid, ov] of Object.entries(state.overrides)) {
      const b = campMap[cid];
      if (!b) continue;
      b.spend = Math.max(0, b.spend + (ov.spendDelta || 0));
      b.extPeople = Math.max(0, b.extPeople + (ov.peopleDelta || 0));
      b.regs = Math.max(0, b.regs + (ov.regsDelta || 0));
      b.confirmed = Math.max(0, b.confirmed + Math.round((ov.regsDelta || 0) * 0.85));
      b.visitors = Math.max(0, b.visitors + (ov.visitorsDelta || 0));
      extraGlobalVisitors += (ov.visitorsDelta || 0);
      if (ov.statusTag) b.statusOverride = ov.statusTag;
    }
    for (const c of state.customCampaigns) {
      extraGlobalVisitors += (c.baseVisitors || 0);
    }

    // 10. Derived KPIs per campaign + totals
    const campaignRows = Object.values(campMap).map(b => {
      const ctr = b.impressions > 0 ? (100 * b.clicks) / b.impressions : 0;
      const regRate = b.extPeople > 0 ? (100 * b.regs) / b.extPeople : 0;
      const showRate = b.confirmed > 0 ? (100 * b.visitors) / b.confirmed : 0;
      const cacReg = b.regs > 0 ? b.spend / b.regs : 0;
      const cacVis = b.visitors > 0 ? b.spend / b.visitors : 0;
      const optOutRate = b.nurtureSent > 0 ? (100 * b.optOuts) / b.nurtureSent : 0;

      let verdict = 'HEALTHY';
      let verdictTone = 'blue';
      if (b.statusOverride !== 'AUTO') {
        verdict = b.statusOverride;
        verdictTone = verdict === 'SCALE' ? 'green' : verdict === 'PAUSED' ? 'red' : 'amber';
      } else if (b.visitors === 0 && b.spend > 0) {
        verdict = 'MONITOR';
        verdictTone = 'slate';
      } else if (cacVis > 200 || optOutRate > 15 || (b.confirmed >= 50 && showRate < 65)) {
        verdict = cacVis > 300 ? 'STOP / BARTER' : 'CAP & FIX';
        verdictTone = 'red';
      } else if (cacVis > 0 && cacVis <= 110 && showRate >= 80) {
        verdict = 'SCALE';
        verdictTone = 'green';
      }

      return {
        ...b,
        ctr,
        regRate,
        showRate,
        cacReg,
        cacVis,
        optOutRate,
        verdict,
        verdictTone
      };
    });

    const totals = campaignRows.reduce((acc, r) => {
      acc.spend += r.spend;
      acc.impressions += r.impressions;
      acc.clicks += r.clicks;
      acc.sessions += r.sessions;
      acc.regStarts += r.regStarts;
      acc.extPeople += r.extPeople;
      acc.regs += r.regs;
      acc.confirmed += r.confirmed;
      acc.cancelled += r.cancelled;
      acc.waitlisted += r.waitlisted;
      acc.campVisitors += r.visitors;
      acc.optOuts += r.optOuts;
      acc.nurtureSent += r.nurtureSent;
      return acc;
    }, {
      spend: 0, impressions: 0, clicks: 0, sessions: 0, regStarts: 0,
      extPeople: 0, regs: 0, confirmed: 0, cancelled: 0, waitlisted: 0,
      campVisitors: 0, optOuts: 0, nurtureSent: 0
    });

    totals.walkinPeople = walkinPeople;
    totals.extPeople += walkinPeople;
    totals.walkinVisitors = walkinVisitorSet.size;
    totals.uniqueVisitors = globalVisitorSet.size + extraGlobalVisitors;
    totals.blendedCacVis = totals.uniqueVisitors > 0 ? totals.spend / totals.uniqueVisitors : 0;
    totals.blendedCacReg = totals.regs > 0 ? totals.spend / totals.regs : 0;
    totals.showRate = totals.confirmed > 0 ? (100 * totals.campVisitors) / totals.confirmed : 0;
    totals.regRate = totals.extPeople > 0 ? (100 * totals.regs) / totals.extPeople : 0;
    totals.unredeemedConfirmed = Math.max(0, totals.confirmed - totals.campVisitors);

    // 11. Generate automated diagnostic findings
    const alerts = [];
    const sortedByCac = [...campaignRows].filter(c => c.visitors > 0 && c.spend > 0).sort((a, b) => b.cacVis - a.cacVis);
    if (sortedByCac.length) {
      const worst = sortedByCac[0];
      const best = sortedByCac[sortedByCac.length - 1];
      if (worst.cacVis > 180) {
        alerts.push({
          tone: 'crit',
          title: `High CAC Burn: ${worst.name} (${worst.id}) at ₹${worst.cacVis.toFixed(1)}/visitor`,
          body: `${worst.name} spent ₹${worst.spend.toLocaleString('en-IN')} (${((100 * worst.spend) / Math.max(1, totals.spend)).toFixed(1)}% of total spend) for ${worst.visitors} visitors (${worst.showRate.toFixed(1)}% show rate). Recommend shifting spend toward ${best.name} (₹${best.cacVis.toFixed(1)} CAC, ${best.showRate.toFixed(1)}% show).`
        });
      }
      alerts.push({
        tone: 'good',
        title: `Efficiency Leader: ${best.name} (${best.id}) at ₹${best.cacVis.toFixed(1)}/visitor`,
        body: `Delivered ${best.visitors} verified visitors on ₹${best.spend.toLocaleString('en-IN')} spend with ${best.regRate.toFixed(1)}% registration rate and ${best.showRate.toFixed(1)}% show rate.`
      });
    }

    const highOpt = campaignRows.filter(c => c.nurtureSent >= 50 && c.optOutRate > 15);
    for (const h of highOpt) {
      alerts.push({
        tone: 'warn',
        title: `Nurture Fatigue Alert: ${h.name} (${h.id}) has ${h.optOutRate.toFixed(1)}% opt-out rate`,
        body: `${h.optOuts} out of ${h.nurtureSent} nurtured students opted out (${h.cancelled} cancellations). Frequency cap & retargeting narrowing required.`
      });
    }

    if (totals.unredeemedConfirmed > 100) {
      alerts.push({
        tone: 'warn',
        title: `Post-Registration Drop-off: ${totals.unredeemedConfirmed} confirmed seats did not check in`,
        body: `Alongside ${totals.cancelled} cancellations and ${totals.waitlisted} waitlisted leads, a T-24h WhatsApp RSVP + waitlist backfill workflow is the highest-leverage recovery lever.`
      });
    }

    if (totals.spend > activeTarget.budget) {
      alerts.push({
        tone: 'crit',
        title: `Budget Overrun Alert: Spend ₹${totals.spend.toLocaleString('en-IN')} exceeds ₹${activeTarget.budget.toLocaleString('en-IN')}`,
        body: `Pause high-CAC channels immediately to protect unit economics.`
      });
    }

    return {
      asOfDate,
      activeTarget,
      totals,
      campaigns: campaignRows,
      weekly: Object.values(weekly).sort((a, b) => a.week.localeCompare(b.week)),
      alerts
    };
  }

  function fmtINR(n) {
    return '₹' + Math.round(n).toLocaleString('en-IN');
  }

  function renderAll() {
    const asOfDate = ALL_DATES[state.dateIdx] || ALL_DATES[ALL_DATES.length - 1];
    const snap = computeSnapshot(asOfDate);
    window.LIVE_SNAPSHOT = snap;
    window.APP_STATE = state;

    document.getElementById('snapshotDateLabel').textContent = asOfDate;
    document.getElementById('planVersionLabel').textContent = snap.activeTarget.version;

    // Hygiene Banner
    const h = RAW.data_hygiene;
    const overrideCount = Object.keys(state.overrides).length + state.customCampaigns.length;
    document.getElementById('hygieneBanner').innerHTML = `
      <div>
        <strong>Data Hygiene Applied:</strong> Removed ${h.duplicate_dm_rows_removed + h.duplicate_rh_rows_removed + h.duplicate_chk_rows_removed} duplicate retry rows, excluded ${h.excluded_non_external} internal/staff/test profiles, and deduplicated multi-day scans to unique external verified visitors.
      </div>
      <div>
        ${overrideCount > 0 ? `<span class="pill pill-amber">${overrideCount} Live Override(s) Active</span>` : `<span class="pill pill-blue">Clean Historical Baseline</span>`}
      </div>
    `;

    // KPI Cards
    const t = snap.totals;
    const tgt = snap.activeTarget;
    const pct = (a, b) => b > 0 ? Math.min(100, Math.round((100 * a) / b)) : 0;
    document.getElementById('kpiGrid').innerHTML = `
      <div class="kpi-card">
        <div class="kpi-label">Identified Ext People</div>
        <div class="kpi-val">${t.extPeople.toLocaleString('en-IN')}</div>
        <div class="kpi-sub">Goal: ${tgt.people_goal.toLocaleString('en-IN')} (${pct(t.extPeople, tgt.people_goal)}%) &bull; incl. ${t.walkinPeople} walk-in</div>
        <div class="progress-track"><div class="progress-fill" style="width:${pct(t.extPeople, tgt.people_goal)}%"></div></div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">External Registrations</div>
        <div class="kpi-val">${t.regs.toLocaleString('en-IN')}</div>
        <div class="kpi-sub">Goal: ${tgt.reg_goal.toLocaleString('en-IN')} (${pct(t.regs, tgt.reg_goal)}%) &bull; ${t.confirmed.toLocaleString('en-IN')} confirmed</div>
        <div class="progress-track"><div class="progress-fill" style="width:${pct(t.regs, tgt.reg_goal)}%"></div></div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Unique Verified Visitors</div>
        <div class="kpi-val" style="color:${t.uniqueVisitors >= tgt.visitor_goal ? 'var(--green)' : 'var(--blue)'}">${t.uniqueVisitors.toLocaleString('en-IN')}</div>
        <div class="kpi-sub">Goal: ${tgt.visitor_goal.toLocaleString('en-IN')} (${pct(t.uniqueVisitors, tgt.visitor_goal)}%) &bull; ${t.showRate.toFixed(1)}% camp. show</div>
        <div class="progress-track"><div class="progress-fill" style="width:${pct(t.uniqueVisitors, tgt.visitor_goal)}%; background:${t.uniqueVisitors >= tgt.visitor_goal ? 'var(--green)' : 'var(--blue)'}"></div></div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Net Marketing Spend</div>
        <div class="kpi-val">${fmtINR(t.spend)}</div>
        <div class="kpi-sub">Cap: ${fmtINR(tgt.budget)} (${pct(t.spend, tgt.budget)}%)</div>
        <div class="progress-track"><div class="progress-fill" style="width:${pct(t.spend, tgt.budget)}%; background:${t.spend > tgt.budget ? 'var(--red)' : '#0f172a'}"></div></div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Blended CAC / Visitor</div>
        <div class="kpi-val">₹${t.blendedCacVis.toFixed(1)}</div>
        <div class="kpi-sub">CAC/Reg: ₹${t.blendedCacReg.toFixed(1)} &bull; Opt-outs: ${t.optOuts}</div>
        <div class="progress-track"><div class="progress-fill" style="width:${Math.min(100, Math.round(100 * 100 / Math.max(50, t.blendedCacVis)))}%; background:var(--amber)"></div></div>
      </div>
    `;

    // Funnel SVG Bars
    const funnelStages = [
      { label: 'Landing Sessions (Anon)', val: t.sessions, color: '#94a3b8' },
      { label: 'Reg Starts (Anon)', val: t.regStarts, color: '#64748b' },
      { label: 'Identified Ext People', val: t.extPeople, color: '#3b82f6' },
      { label: 'External Registrations', val: t.regs, color: '#2563eb' },
      { label: 'Latest Confirmed', val: t.confirmed, color: '#1d4ed8' },
      { label: 'Unique Verified Visitors', val: t.uniqueVisitors, color: '#059669' }
    ];
    const maxF = Math.max(1, funnelStages[0].val);
    document.getElementById('funnelSvgContainer').innerHTML = funnelStages.map((s, idx) => {
      const w = Math.max(4, Math.round((100 * s.val) / maxF));
      const conv = idx > 0 && funnelStages[idx - 1].val > 0 ? ` (${((100 * s.val) / funnelStages[idx - 1].val).toFixed(1)}% prev)` : '';
      return `
        <div style="margin-bottom:8px;">
          <div style="display:flex; justify-content:space-between; font-size:11.5px; margin-bottom:2px;">
            <span style="font-weight:600;">${s.label}</span>
            <span><strong>${s.val.toLocaleString('en-IN')}</strong><span style="color:var(--muted); font-size:10.5px;">${conv}</span></span>
          </div>
          <div style="height:12px; background:#f1f5f9; border-radius:6px; overflow:hidden;">
            <div style="width:${w}%; height:100%; background:${s.color}; border-radius:6px;"></div>
          </div>
        </div>
      `;
    }).join('');

    // Channel CAC vs Show Rate Chart
    const activeCamps = snap.campaigns.filter(c => c.spend > 0 || c.visitors > 0);
    const maxCac = Math.max(350, ...activeCamps.map(c => c.cacVis));
    document.getElementById('channelChartContainer').innerHTML = activeCamps.map(c => {
      const cacW = Math.min(100, Math.round((100 * c.cacVis) / maxCac));
      const color = c.cacVis > 200 ? 'var(--red)' : c.cacVis <= 105 ? 'var(--green)' : 'var(--amber)';
      return `
        <div style="margin-bottom:8px;">
          <div style="display:flex; justify-content:space-between; font-size:11.5px; margin-bottom:2px;">
            <span style="font-weight:600;">${c.id} ${c.name}</span>
            <span><strong>₹${c.cacVis.toFixed(0)} CAC</strong> &bull; <span style="color:var(--muted)">${c.visitors} vis (${c.showRate.toFixed(0)}% show)</span></span>
          </div>
          <div style="height:11px; background:#f1f5f9; border-radius:6px; overflow:hidden;">
            <div style="width:${cacW}%; height:100%; background:${color}; border-radius:6px;"></div>
          </div>
        </div>
      `;
    }).join('');

    // Weekly Trend SVG
    const wks = snap.weekly;
    if (wks.length) {
      const W = 740, H = 155, padL = 38, padR = 16, padT = 16, padB = 26;
      const maxSp = Math.max(10000, ...wks.map(w => w.spend));
      const maxRs = Math.max(100, ...wks.map(w => w.regStarts));
      const barW = Math.max(12, Math.floor((W - padL - padR) / wks.length) - 8);
      const bars = wks.map((w, i) => {
        const x = padL + i * ((W - padL - padR) / wks.length) + 4;
        const h = Math.max(0, Math.round(((Math.max(0, w.spend)) / maxSp) * (H - padT - padB)));
        const y = H - padB - h;
        return `<rect x="${x}" y="${y}" width="${barW}" height="${h}" rx="3" fill="${w.spend < 0 ? '#dc2626' : '#cbd5e1'}"><title>${w.week}: Spend ₹${w.spend} | RegStarts ${w.regStarts}</title></rect>
                <text x="${x + barW / 2}" y="${H - 8}" text-anchor="middle" font-size="9.5" fill="#64748b">${w.week}</text>`;
      }).join('');
      const pts = wks.map((w, i) => {
        const x = padL + i * ((W - padL - padR) / wks.length) + 4 + barW / 2;
        const y = H - padB - Math.round((w.regStarts / maxRs) * (H - padT - padB));
        return `${x},${y}`;
      }).join(' ');
      const dots = wks.map((w, i) => {
        const x = padL + i * ((W - padL - padR) / wks.length) + 4 + barW / 2;
        const y = H - padB - Math.round((w.regStarts / maxRs) * (H - padT - padB));
        return `<circle cx="${x}" cy="${y}" r="3.5" fill="#2563eb"><title>${w.week}: ${w.regStarts} Reg Starts</title></circle>`;
      }).join('');
      document.getElementById('weeklyTrendContainer').innerHTML = `
        <svg viewBox="0 0 ${W} ${H}" style="width:100%; height:165px; display:block;">
          <line x1="${padL}" y1="${H - padB}" x2="${W - padR}" y2="${H - padB}" stroke="#e2e8f0" />
          ${bars}
          <polyline fill="none" stroke="#2563eb" stroke-width="2.2" points="${pts}" />
          ${dots}
        </svg>
        <div style="display:flex; gap:16px; font-size:11px; color:var(--muted); margin-top:4px;">
          <span><span style="display:inline-block;width:10px;height:10px;background:#cbd5e1;border-radius:2px;margin-right:4px;"></span>Weekly Net Spend (₹)</span>
          <span><span style="display:inline-block;width:10px;height:3px;background:#2563eb;vertical-align:middle;margin-right:4px;"></span>Weekly Registration Starts</span>
        </div>
      `;
    } else {
      document.getElementById('weeklyTrendContainer').innerHTML = '<div class="card-note">No marketing activity recorded yet as of selected date.</div>';
    }

    // Campaign Summary Table
    document.getElementById('campaignSummaryTable').innerHTML = `
      <thead>
        <tr>
          <th>Campaign</th><th>Owner</th><th class="num">Spend</th><th class="num">Ext Ppl</th>
          <th class="num">Regs (Reg%)</th><th class="num">Conf</th><th class="num">Canc</th>
          <th class="num">Visitors (Show%)</th><th class="num">Opt-Outs</th><th class="num">CAC/Vis</th><th>Signal</th>
        </tr>
      </thead>
      <tbody>
        ${snap.campaigns.map(c => `
          <tr>
            <td><strong>${c.id} &bull; ${c.name}</strong></td>
            <td>${c.owner}</td>
            <td class="num">${fmtINR(c.spend)}</td>
            <td class="num">${c.extPeople}</td>
            <td class="num">${c.regs} <span style="color:var(--muted)">(${c.regRate.toFixed(0)}%)</span></td>
            <td class="num">${c.confirmed}</td>
            <td class="num">${c.cancelled}</td>
            <td class="num"><strong>${c.visitors}</strong> <span style="color:var(--muted)">(${c.showRate.toFixed(1)}%)</span></td>
            <td class="num">${c.optOuts} ${c.nurtureSent > 0 ? `<span style="color:var(--muted)">(${c.optOutRate.toFixed(0)}%)</span>` : ''}</td>
            <td class="num"><strong>${c.visitors > 0 ? '₹' + c.cacVis.toFixed(1) : '—'}</strong></td>
            <td><span class="pill pill-${c.verdictTone}">${c.verdict}</span></td>
          </tr>
        `).join('')}
        <tr style="background:#f8fafc; font-weight:700;">
          <td>WALKIN &bull; Direct Walk-ins</td>
          <td>On-ground</td>
          <td class="num">₹0</td>
          <td class="num">${t.walkinPeople}</td>
          <td class="num">0</td>
          <td class="num">0</td>
          <td class="num">0</td>
          <td class="num">${t.walkinVisitors}</td>
          <td class="num">0</td>
          <td class="num">₹0.0</td>
          <td><span class="pill pill-slate">ORGANIC</span></td>
        </tr>
      </tbody>
    `;

    // Diagnostics Alerts
    document.getElementById('diagnosticAlerts').innerHTML = snap.alerts.map(a => `
      <div class="alert-item ${a.tone}">
        <strong>${a.title}</strong>
        <div style="margin-top:2px; color:#334155;">${a.body}</div>
      </div>
    `).join('');

    // Decision Matrix Table
    document.getElementById('decisionMatrixTable').innerHTML = `
      <thead>
        <tr>
          <th>Channel</th><th class="num">Spend Share</th><th class="num">Visitor Share</th>
          <th class="num">CAC/Vis</th><th class="num">Show Rate</th><th class="num">Opt-Out%</th>
          <th>Recommendation</th><th>Concrete Next Action</th>
        </tr>
      </thead>
      <tbody>
        ${snap.campaigns.map(c => {
          const spSh = t.spend > 0 ? (100 * c.spend) / t.spend : 0;
          const vSh = t.uniqueVisitors > 0 ? (100 * c.visitors) / t.uniqueVisitors : 0;
          let rec = 'Maintain & monitor weekly';
          if (c.verdict === 'SCALE') rec = 'Increase budget +40%; deploy squad passes / referral perks';
          else if (c.verdict === 'CAP & FIX') rec = 'Cut cold broad reach by 65%; narrow to LP retargeting only';
          else if (c.verdict === 'STOP / BARTER') rec = 'Zero cash upfront; convert to ₹50/check-in performance bounty';
          return `
            <tr>
              <td><strong>${c.id} &bull; ${c.name}</strong></td>
              <td class="num">${spSh.toFixed(1)}%</td>
              <td class="num">${vSh.toFixed(1)}%</td>
              <td class="num">₹${c.cacVis.toFixed(1)}</td>
              <td class="num">${c.showRate.toFixed(1)}%</td>
              <td class="num">${c.optOutRate.toFixed(1)}%</td>
              <td><span class="pill pill-${c.verdictTone}">${c.verdict}</span></td>
              <td>${rec}</td>
            </tr>
          `;
        }).join('')}
      </tbody>
    `;

    renderTasks();
    renderSelectOptions(snap.campaigns);
    renderOverridesList();
    renderSimulator(snap);
  }

  function renderTasks() {
    const filter = document.getElementById('taskFilterStatus').value;
    const filtered = state.tasks.filter(t => filter === 'ALL' || t.status === filter);
    const doneCnt = state.tasks.filter(t => t.status === 'Done').length;
    document.getElementById('taskStatsLabel').textContent = `${state.tasks.length} total action items • ${doneCnt} completed`;

    document.getElementById('tasksTable').innerHTML = `
      <thead>
        <tr><th>Task / Action Item</th><th>Camp</th><th>Owner</th><th>Deadline</th><th>Priority</th><th>Expected Impact</th><th>Status</th><th></th></tr>
      </thead>
      <tbody>
        ${filtered.map(tk => `
          <tr>
            <td><strong>${tk.title}</strong></td>
            <td><span class="pill pill-slate">${tk.campaign}</span></td>
            <td>${tk.owner}</td>
            <td>${tk.deadline}</td>
            <td><span class="pill ${tk.priority === 'High' ? 'pill-red' : tk.priority === 'Medium' ? 'pill-amber' : 'pill-slate'}">${tk.priority}</span></td>
            <td style="color:var(--muted);">${tk.impact || '—'}</td>
            <td>
              <select class="task-status-sel" data-id="${tk.id}" style="padding:3px 6px; font-size:11px;">
                ${['To Do', 'In Progress', 'Blocked', 'Done'].map(s => `<option value="${s}" ${tk.status === s ? 'selected' : ''}>${s}</option>`).join('')}
              </select>
            </td>
            <td><button class="btn btn-danger btn-sm task-del-btn" data-id="${tk.id}">&times;</button></td>
          </tr>
        `).join('')}
      </tbody>
    `;

    document.querySelectorAll('.task-status-sel').forEach(sel => {
      sel.addEventListener('change', e => {
        const tk = state.tasks.find(x => x.id === e.target.dataset.id);
        if (tk) { tk.status = e.target.value; saveState(); renderTasks(); }
      });
    });
    document.querySelectorAll('.task-del-btn').forEach(btn => {
      btn.addEventListener('click', e => {
        state.tasks = state.tasks.filter(x => x.id !== e.target.dataset.id);
        saveState();
        renderTasks();
      });
    });
  }

  function renderSelectOptions(campaigns) {
    const taskSel = document.getElementById('taskCampaignSelect');
    const ovSel = document.getElementById('ovCampaignSelect');
    const prevTask = taskSel.value;
    const prevOv = ovSel.value;
    taskSel.innerHTML = `<option value="ALL">ALL</option>` + campaigns.map(c => `<option value="${c.id}">${c.id} - ${c.name}</option>`).join('');
    ovSel.innerHTML = campaigns.map(c => `<option value="${c.id}">${c.id} - ${c.name}</option>`).join('');
    if (prevTask) taskSel.value = prevTask;
    if (prevOv) ovSel.value = prevOv;
  }

  function renderOverridesList() {
    const keys = Object.keys(state.overrides);
    const box = document.getElementById('activeOverridesList');
    if (!keys.length && !state.customCampaigns.length) {
      box.textContent = 'No live overrides active. Showing pure deduplicated CampusFest 2025 records.';
      return;
    }
    box.innerHTML = `<strong>Active Edits:</strong> ` +
      keys.map(k => {
        const o = state.overrides[k];
        return `<span class="pill pill-amber">${k}: Spend ${o.spendDelta >= 0 ? '+' : ''}${o.spendDelta}, Vis ${o.visitorsDelta >= 0 ? '+' : ''}${o.visitorsDelta}, ${o.statusTag}</span>`;
      }).join(' ') + ' ' +
      state.customCampaigns.map(c => `<span class="pill pill-blue">+${c.id} ${c.name}</span>`).join(' ');
  }

  function renderSimulator(snap) {
    const c02Cut = Number(document.getElementById('simC02Cut').value);
    const c03Cut = Number(document.getElementById('simC03Cut').value);
    const rescuePct = Number(document.getElementById('simRescuePct').value);
    const freedBudget = c02Cut + c03Cut;
    // Historical CAC: C02=273.5, C03=337.1, Winner weighted avg (C01/C04/C05) ~ 86
    const lostVis = Math.round(c02Cut / 273.5 + c03Cut / 337.1);
    const gainedVis = Math.round(freedBudget / 86);
    const rescueVis = Math.round((snap.totals.unredeemedConfirmed * rescuePct) / 100);
    const netProjected = snap.totals.uniqueVisitors - lostVis + gainedVis + rescueVis;
    const netDelta = netProjected - snap.totals.uniqueVisitors;

    document.getElementById('simC02CutLabel').textContent = fmtINR(c02Cut);
    document.getElementById('simC03CutLabel').textContent = fmtINR(c03Cut);
    document.getElementById('simRescueLabel').textContent = `${rescuePct}% (+${rescueVis} vis)`;
    document.getElementById('simOutputBox').innerHTML = `
      <div style="font-size:12px; color:#1e3a8a;"><strong>Projected Outcome (Same Total Spend):</strong></div>
      <div style="font-size:20px; font-weight:800; color:#1d4ed8; margin-top:2px;">${netProjected.toLocaleString('en-IN')} Visitors <span style="font-size:12.5px; color:var(--green);">(${netDelta >= 0 ? '+' : ''}${netDelta} net)</span></div>
      <div style="font-size:11px; color:#334155; margin-top:3px;">
        Reallocating ${fmtINR(freedBudget)} sacrifices ~${lostVis} high-CAC visitors, adds ~${gainedVis} via C01/C04/C05 (@ ₹86 avg CAC), plus ${rescueVis} rescued no-shows.
      </div>
    `;
  }

  // Expose helper for Copilot to add confirmed tasks
  window.addGrowthTask = function (taskObj) {
    state.tasks.unshift({
      id: 'T' + Date.now().toString().slice(-4),
      title: taskObj.title,
      campaign: taskObj.campaign || 'ALL',
      owner: taskObj.owner || 'Gaurav Kumar',
      deadline: taskObj.deadline || '2025-04-08',
      priority: taskObj.priority || 'High',
      status: 'To Do',
      impact: taskObj.impact || 'Copilot recommended'
    });
    saveState();
    renderTasks();
  };

  // Event Bindings
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById('tab-' + btn.dataset.tab).classList.add('active');
    });
  });

  const slider = document.getElementById('dateSlider');
  slider.max = ALL_DATES.length - 1;
  slider.value = state.dateIdx;
  slider.addEventListener('input', e => {
    state.dateIdx = Number(e.target.value);
    saveState();
    renderAll();
  });

  document.getElementById('reloadExcelBtn').addEventListener('click', async () => {
    if (window.location.protocol === 'file:') {
      alert('To hot-reload Attendee Dataset.xlsx directly from disk, run "python server.py" inside risa-growth-center/ and open http://127.0.0.1:8080 (or use Tab 4 Data Editor for live edits).');
      return;
    }
    try {
      const r = await fetch('/api/reload-excel', { method: 'POST' });
      const ct = r.headers.get('content-type') || '';
      if (!r.ok || !ct.includes('application/json')) {
        alert('Hosted static mode detected (Vercel). Live Excel disk reload requires local "python server.py" — use Tab 4 (Data Editor & What-If) to mutate live campaign data right here in the browser.');
        return;
      }
      const res = await r.json();
      if (res.ok) {
        alert(`Rebuilt data.js from Attendee Dataset.xlsx (${res.daily_rows} daily rows, ${res.ext_people} ext people, ${res.verified_checkins} verified check-ins). Reloading...`);
        window.location.reload();
      } else {
        alert('Excel reload failed: ' + res.error);
      }
    } catch (err) {
      alert('Hosted static mode: live Excel disk reload requires local "python server.py". Use Tab 4 (Data Editor & What-If) to test live changes.');
    }
  });

  document.getElementById('resetDataBtn').addEventListener('click', () => {
    state.dateIdx = ALL_DATES.length - 1;
    state.overrides = {};
    state.customCampaigns = [];
    state.tasks = JSON.parse(JSON.stringify(DEFAULT_TASKS));
    slider.value = state.dateIdx;
    saveState();
    renderAll();
  });

  document.getElementById('newTaskForm').addEventListener('submit', e => {
    e.preventDefault();
    window.addGrowthTask({
      title: document.getElementById('taskTitleInput').value.trim(),
      campaign: document.getElementById('taskCampaignSelect').value,
      owner: document.getElementById('taskOwnerInput').value.trim(),
      deadline: document.getElementById('taskDeadlineInput').value,
      priority: document.getElementById('taskPrioritySelect').value,
      impact: 'Manual team entry'
    });
    document.getElementById('taskTitleInput').value = '';
  });

  document.getElementById('taskFilterStatus').addEventListener('change', renderTasks);

  document.getElementById('overrideForm').addEventListener('submit', e => {
    e.preventDefault();
    const cid = document.getElementById('ovCampaignSelect').value;
    state.overrides[cid] = {
      spendDelta: Number(document.getElementById('ovSpendDelta').value) || 0,
      peopleDelta: Number(document.getElementById('ovPeopleDelta').value) || 0,
      regsDelta: Number(document.getElementById('ovRegsDelta').value) || 0,
      visitorsDelta: Number(document.getElementById('ovVisitorsDelta').value) || 0,
      statusTag: document.getElementById('ovStatusTag').value
    };
    saveState();
    renderAll();
  });

  document.getElementById('clearOverridesBtn').addEventListener('click', () => {
    state.overrides = {};
    state.customCampaigns = [];
    saveState();
    renderAll();
  });

  document.getElementById('newCampaignForm').addEventListener('submit', e => {
    e.preventDefault();
    const nextIdx = 8 + state.customCampaigns.length;
    const id = 'C' + String(nextIdx).padStart(2, '0');
    state.customCampaigns.push({
      id,
      name: document.getElementById('ncName').value.trim(),
      channel: document.getElementById('ncChannel').value.trim(),
      owner: document.getElementById('ncOwner').value.trim(),
      isCustom: true,
      baseSpend: Number(document.getElementById('ncSpend').value) || 0,
      basePeople: Number(document.getElementById('ncPeople').value) || 0,
      baseRegs: Number(document.getElementById('ncRegs').value) || 0,
      baseVisitors: Number(document.getElementById('ncVisitors').value) || 0
    });
    saveState();
    renderAll();
    document.getElementById('ncName').value = '';
  });

  ['simC02Cut', 'simC03Cut', 'simRescuePct'].forEach(id => {
    document.getElementById(id).addEventListener('input', () => renderSimulator(window.LIVE_SNAPSHOT));
  });

  renderAll();
})();
