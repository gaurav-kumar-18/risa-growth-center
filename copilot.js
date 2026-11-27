(function () {
  const chatBox = document.getElementById('chatMessages');
  const chatForm = document.getElementById('chatForm');
  const chatInput = document.getElementById('chatInput');
  const context = { lastCampaignId: null, lastTopic: null };

  function fmtINR(n) {
    return '₹' + Math.round(n).toLocaleString('en-IN');
  }

  function findCampaignInQuery(q, campaigns) {
    const low = q.toLowerCase();
    for (const c of campaigns) {
      if (low.includes(c.id.toLowerCase()) || low.includes(c.name.toLowerCase())) return c;
    }
    if (low.includes('ambassador')) return campaigns.find(c => c.id === 'C01');
    if (low.includes('paid') || low.includes('social')) return campaigns.find(c => c.id === 'C02');
    if (low.includes('creator')) return campaigns.find(c => c.id === 'C03');
    if (low.includes('college')) return campaigns.find(c => c.id === 'C04');
    if (low.includes('referral')) return campaigns.find(c => c.id === 'C05');
    if (low.includes('organic') || low.includes('search')) return campaigns.find(c => c.id === 'C06');
    if (low.includes('community')) return campaigns.find(c => c.id === 'C07');
    return null;
  }

  // Deterministic, live-data-grounded analytical engine
  function runLocalAnalyst(query) {
    const snap = window.LIVE_SNAPSHOT;
    const tasks = window.APP_STATE.tasks;
    const t = snap.totals;
    const tgt = snap.activeTarget;
    const q = query.trim();
    const low = q.toLowerCase();

    // 1. Out-of-scope / missing data detection (Honest Uncertainty Handling)
    const missingChecks = [
      { keys: ['sponsor', 'sponsorship', 'beardo', 'mosaic', 'maple', 'brand deal', 'confirmed cash', 'revenue', 'ticket price', 'profit'], msg: 'sponsorship cash collected, brand deal values, or ticket pricing (note: the companion Sponsor Dataset records only observational campaign links for Beardo→C03, Mosaic Mobility→C04, Maple Devices→C07 and does not establish incremental visitor impact or bank cash receipt)' },
      { keys: ['weather', 'rain', 'temperature'], msg: 'weather conditions during CampusFest' },
      { keys: ['email address', 'phone number', 'mobile', 'contact details', 'pii', 'age', 'gender', 'city'], msg: 'attendee PII (emails/phones) or demographic attributes (age/gender/college name)' },
      { keys: ['watch time', 'ad creative', 'video', 'roas', 'ltv'], msg: 'creative-level video watch time or revenue-based ROAS/LTV' }
    ];
    for (const chk of missingChecks) {
      if (chk.keys.some(k => low.includes(k))) {
        return {
          tag: { cls: 'tag-uncertain', text: 'Insufficient Data / Out of Scope' },
          html: `<h4>Cannot Answer From Current Dataset</h4>
                 <p>The active <strong>Challenge A (Attendee Growth)</strong> dataset as of <strong>${snap.asOfDate}</strong> does not contain <strong>${chk.msg}</strong>.</p>
                 <ul>
                   <li><strong>What I do have:</strong> Daily marketing spend (₹${t.spend.toLocaleString('en-IN')}), impressions, clicks, sessions, ${t.extPeople} identified external people, ${t.regs} external registrations, ${t.uniqueVisitors} unique verified visitors, and ${tasks.length} team tasks.</li>
                   <li><strong>Note:</strong> Per source guidance, campaign attribution here is observational only and does not prove causal lift or financial cash collected.</li>
                 </ul>`
        };
      }
    }

    // Causal proof question
    if (low.includes('cause') || low.includes('causal') || low.includes('prove increment')) {
      return {
        tag: { cls: 'tag-uncertain', text: 'Observational Attribution Limit' },
        html: `<h4>Correlation vs. Causation Boundary</h4>
               <p>Our source records (<code>People</code>, <code>Registrations</code>, <code>Check-ins</code>) track <strong>source attribution relationships</strong>, not randomized holdouts.</p>
               <p>For example, <strong>Campus Ambassadors (C01)</strong> shows 390 visitors and <strong>College Partnerships (C04)</strong> shows 385 visitors, while 125 visitors arrived as unattributed walk-ins—so we cannot claim pure causal incrementality without running the A/B holdout tests defined in our strategy.</p>`
      };
    }

    // 2. Budget Shift / What-If Calculation
    const shiftMatch = low.match(/(?:shift|move|reallocate)\s*₹?\s*([\d,]+)\s*(k)?/i);
    if (shiftMatch || (low.includes('what if') && (low.includes('budget') || low.includes('spend')))) {
      let amount = 50000;
      if (shiftMatch) {
        amount = Number(shiftMatch[1].replace(/,/g, ''));
        if (shiftMatch[2]) amount *= 1000;
      }
      const campsMentioned = [];
      for (const c of snap.campaigns) {
        if (low.includes(c.id.toLowerCase()) || low.includes(c.name.toLowerCase())) campsMentioned.push(c);
      }
      const fromC = campsMentioned[0] || snap.campaigns.find(c => c.id === 'C02');
      const toC = campsMentioned[1] || snap.campaigns.find(c => c.id === 'C04');
      const cappedShift = Math.min(amount, fromC.spend);
      const lost = fromC.cacVis > 0 ? Math.round(cappedShift / fromC.cacVis) : 0;
      const gained = toC.cacVis > 0 ? Math.round(cappedShift / toC.cacVis) : 0;
      const net = gained - lost;
      const projTotal = t.uniqueVisitors + net;

      context.lastCampaignId = toC.id;
      return {
        tag: { cls: 'tag-action', text: 'Live Scenario Calculation' },
        html: `<h4>Reallocation Simulation: ${fmtINR(cappedShift)} (${fromC.id} &rarr; ${toC.id})</h4>
               <ul>
                 <li><strong>Observed Evidence:</strong> Currently ${fromC.name} runs at <strong>₹${fromC.cacVis.toFixed(1)}/visitor</strong> vs. ${toC.name} at <strong>₹${toC.cacVis.toFixed(1)}/visitor</strong>.</li>
                 <li><strong>Linear Assumption:</strong> Assuming constant marginal CAC, cutting ${fmtINR(cappedShift)} from ${fromC.name} forfeits ~<strong>${lost} visitors</strong> while reinvesting in ${toC.name} adds ~<strong>${gained} visitors</strong>.</li>
                 <li><strong>Net Impact:</strong> <strong>${net >= 0 ? '+' : ''}${net} net visitors</strong> (projected total: <strong>${projTotal.toLocaleString('en-IN')}</strong> vs. ${tgt.visitor_goal.toLocaleString('en-IN')} goal).</li>
               </ul>`,
        proposal: {
          title: `Reallocate ${fmtINR(cappedShift)} from ${fromC.name} to ${toC.name}`,
          campaign: toC.id,
          owner: toC.owner,
          deadline: '2025-04-02',
          priority: 'High',
          impact: `Projected +${net} net visitors`
        }
      };
    }

    // 3. Propose / Create Action Task explicitly
    if (low.includes('task') || low.includes('action') || low.includes('recommend') || low.includes('what should we do') || low.includes('prioritize')) {
      if (low.includes('how many task') || low.includes('open task') || low.includes('list task')) {
        const openTasks = tasks.filter(x => x.status !== 'Done');
        return {
          tag: { cls: 'tag-evidence', text: 'Execution Tracker' },
          html: `<h4>Current Task Queue (${openTasks.length} Open / ${tasks.length} Total)</h4>
                 <ul>${openTasks.slice(0, 5).map(x => `<li><strong>[${x.status}]</strong> ${x.title} (${x.campaign} &bull; ${x.owner} &bull; due ${x.deadline})</li>`).join('')}</ul>`
        };
      }
      const worst = [...snap.campaigns].filter(c => c.visitors > 0 && c.spend > 0).sort((a, b) => b.cacVis - a.cacVis)[0];
      const best = [...snap.campaigns].filter(c => c.visitors > 0 && c.spend > 0).sort((a, b) => a.cacVis - b.cacVis)[0];
      return {
        tag: { cls: 'tag-action', text: 'Recommendation + Task Workflow' },
        html: `<h4>Recommended Next Action (As of ${snap.asOfDate})</h4>
               <p><strong>Evidence:</strong> <strong>${worst.name} (${worst.id})</strong> has the highest acquisition cost at <strong>₹${worst.cacVis.toFixed(1)}/visitor</strong> (${worst.showRate.toFixed(1)}% show, ${worst.optOutRate.toFixed(1)}% opt-out), whereas <strong>${best.name} (${best.id})</strong> acquires visitors at <strong>₹${best.cacVis.toFixed(1)}</strong>.</p>
               <p>Additionally, <strong>${t.unredeemedConfirmed}</strong> confirmed registrants have not checked in—making T-24h RSVP confirmation + waitlist backfill our highest-leverage rescue.</p>`,
        proposal: {
          title: `Cap ${worst.name} spend & shift ₹30,000 into ${best.name}`,
          campaign: worst.id,
          owner: worst.owner,
          deadline: '2025-04-04',
          priority: 'High',
          impact: `Cuts ₹${worst.cacVis.toFixed(0)} CAC burn`
        }
      };
    }

    // 4. Target vs Actuals / Overall Performance
    if (low.includes('target') || low.includes('goal') || low.includes('tracking') || low.includes('summary') || low.includes('overall') || low.includes('how are we')) {
      const visGap = t.uniqueVisitors - tgt.visitor_goal;
      const regGap = t.regs - tgt.reg_goal;
      const pplGap = t.extPeople - tgt.people_goal;
      const budLeft = tgt.budget - t.spend;
      context.lastTopic = 'summary';
      return {
        tag: { cls: 'tag-evidence', text: `Live Snapshot: ${snap.asOfDate}` },
        html: `<h4>Target vs. Actuals (${tgt.version})</h4>
               <ul>
                 <li><strong>Identified Ext People:</strong> ${t.extPeople.toLocaleString('en-IN')} / ${tgt.people_goal.toLocaleString('en-IN')} (${pplGap >= 0 ? '+' + pplGap : pplGap})</li>
                 <li><strong>External Registrations:</strong> ${t.regs.toLocaleString('en-IN')} / ${tgt.reg_goal.toLocaleString('en-IN')} (${regGap >= 0 ? '+' + regGap : regGap}; ${t.confirmed} confirmed)</li>
                 <li><strong>Unique Verified Visitors:</strong> <strong>${t.uniqueVisitors.toLocaleString('en-IN')}</strong> / ${tgt.visitor_goal.toLocaleString('en-IN')} (<strong>${visGap >= 0 ? '+' + visGap + ' ahead' : Math.abs(visGap) + ' short'}</strong>)</li>
                 <li><strong>Budget Used:</strong> ${fmtINR(t.spend)} / ${fmtINR(tgt.budget)} (${budLeft >= 0 ? fmtINR(budLeft) + ' remaining' : fmtINR(Math.abs(budLeft)) + ' over'}) &bull; Blended CAC: <strong>₹${t.blendedCacVis.toFixed(1)}</strong></li>
               </ul>`
      };
    }

    // 5. Worst / Best Campaign or Follow-up ("why is it...", "tell me more")
    let targetCamp = findCampaignInQuery(q, snap.campaigns);
    if (!targetCamp && (low.includes('it ') || low.includes('why') || low.includes('that campaign') || low.includes('explain')) && context.lastCampaignId) {
      targetCamp = snap.campaigns.find(c => c.id === context.lastCampaignId);
    }

    if (low.includes('worst') || low.includes('highest cac') || low.includes('most expensive') || low.includes('underperform')) {
      const sorted = [...snap.campaigns].filter(c => c.visitors > 0 && c.spend > 0).sort((a, b) => b.cacVis - a.cacVis);
      const w = sorted[0];
      const w2 = sorted[1];
      context.lastCampaignId = w.id;
      return {
        tag: { cls: 'tag-evidence', text: 'Bottleneck Diagnosis' },
        html: `<h4>Worst CAC Channel: ${w.name} (${w.id})</h4>
               <ul>
                 <li><strong>CAC / Visitor:</strong> <strong>₹${w.cacVis.toFixed(1)}</strong> (${fmtINR(w.spend)} spent &rarr; ${w.visitors} verified visitors).</li>
                 <li><strong>Root Drivers:</strong> Only <strong>${w.regRate.toFixed(1)}%</strong> of identified people registered (${w.regs}/${w.extPeople}), <strong>${w.showRate.toFixed(1)}%</strong> of confirmed attendees showed up, and <strong>${w.optOutRate.toFixed(1)}%</strong> opted out of nurture emails (${w.optOuts}/${w.nurtureSent}).</li>
                 <li><strong>Runner-up Bottleneck:</strong> ${w2.name} (${w2.id}) at <strong>₹${w2.cacVis.toFixed(1)}/visitor</strong> (${fmtINR(w2.spend)} spend, ${w2.optOuts} opt-outs).</li>
               </ul>`,
        proposal: {
          title: `Audit & pause underperforming segments in ${w.name}`,
          campaign: w.id,
          owner: w.owner,
          deadline: '2025-04-03',
          priority: 'High',
          impact: `Stop ₹${w.cacVis.toFixed(0)} CAC bleed`
        }
      };
    }

    if (low.includes('best') || low.includes('lowest cac') || low.includes('top campaign') || low.includes('highest show')) {
      const sortedCac = [...snap.campaigns].filter(c => c.visitors > 0 && c.spend > 0).sort((a, b) => a.cacVis - b.cacVis);
      const best = sortedCac[0];
      const topVol = [...snap.campaigns].sort((a, b) => b.visitors - a.visitors)[0];
      context.lastCampaignId = best.id;
      return {
        tag: { cls: 'tag-evidence', text: 'Top Performers' },
        html: `<h4>Efficiency &amp; Volume Leaders (As of ${snap.asOfDate})</h4>
               <ul>
                 <li><strong>Lowest CAC:</strong> <strong>${best.name} (${best.id})</strong> at <strong>₹${best.cacVis.toFixed(1)}/visitor</strong> (${best.visitors} visitors on ${fmtINR(best.spend)}, ${best.showRate.toFixed(1)}% show rate).</li>
                 <li><strong>Highest Visitor Volume:</strong> <strong>${topVol.name} (${topVol.id})</strong> with <strong>${topVol.visitors} verified visitors</strong> (${topVol.showRate.toFixed(1)}% show, ₹${topVol.cacVis.toFixed(1)} CAC).</li>
               </ul>`
      };
    }

    if (targetCamp) {
      context.lastCampaignId = targetCamp.id;
      return {
        tag: { cls: 'tag-evidence', text: `Campaign Deep-Dive: ${targetCamp.id}` },
        html: `<h4>${targetCamp.name} (${targetCamp.id}) &mdash; Owner: ${targetCamp.owner}</h4>
               <ul>
                 <li><strong>Spend &amp; Top Funnel:</strong> ${fmtINR(targetCamp.spend)} spend &bull; ${targetCamp.impressions.toLocaleString('en-IN')} impr &bull; ${targetCamp.clicks.toLocaleString('en-IN')} clicks (${targetCamp.ctr.toFixed(2)}% CTR).</li>
                 <li><strong>Person Funnel:</strong> ${targetCamp.extPeople} ext people &rarr; ${targetCamp.regs} regs (${targetCamp.regRate.toFixed(1)}%) &rarr; ${targetCamp.confirmed} confirmed &rarr; <strong>${targetCamp.visitors} verified visitors (${targetCamp.showRate.toFixed(1)}% show)</strong>.</li>
                 <li><strong>Efficiency &amp; Risk:</strong> CAC/Vis = <strong>₹${targetCamp.cacVis.toFixed(1)}</strong> &bull; ${targetCamp.cancelled} cancels &bull; ${targetCamp.optOuts} opt-outs (${targetCamp.optOutRate.toFixed(1)}%).</li>
                 <li><strong>Status Verdict:</strong> <span class="pill pill-${targetCamp.verdictTone}">${targetCamp.verdict}</span></li>
               </ul>`
      };
    }

    // 6. Walk-in / CAC excluding walk-ins / Data hygiene / Weekly trend
    if (low.includes('walk') || low.includes('excluding') || low.includes('duplicate') || low.includes('hygiene')) {
      const campOnlyCac = t.campVisitors > 0 ? t.spend / t.campVisitors : 0;
      return {
        tag: { cls: 'tag-evidence', text: 'Attribution & Hygiene Breakdown' },
        html: `<h4>Walk-ins &amp; Attribution Sensitivity</h4>
               <ul>
                 <li><strong>Campaign-Attributed Visitors:</strong> ${t.campVisitors.toLocaleString('en-IN')} (CAC = <strong>₹${campOnlyCac.toFixed(1)}</strong>).</li>
                 <li><strong>Unattributed Walk-ins:</strong> ${t.walkinVisitors} verified visitors (${t.walkinPeople} walk-in profiles, ₹0 direct spend) bring total unique visitors to <strong>${t.uniqueVisitors.toLocaleString('en-IN')}</strong> (Blended CAC = <strong>₹${t.blendedCacVis.toFixed(1)}</strong>).</li>
                 <li><strong>Hygiene Applied:</strong> Excluded ${RAW_HYGIENE().excluded_non_external} internal/staff/test profiles and ${RAW_HYGIENE().duplicate_dm_rows_removed + RAW_HYGIENE().duplicate_rh_rows_removed + RAW_HYGIENE().duplicate_chk_rows_removed} duplicate import retry rows.</li>
               </ul>`
      };
    }

    if (low.includes('week') || low.includes('trend') || low.includes('w09') || low.includes('w15')) {
      const peakSpend = [...snap.weekly].sort((a, b) => b.spend - a.spend)[0];
      const peakReg = [...snap.weekly].sort((a, b) => b.regStarts - a.regStarts)[0];
      return {
        tag: { cls: 'tag-evidence', text: 'Weekly Time-Series Analysis' },
        html: `<h4>Weekly Spend vs. Conversion Trend</h4>
               <ul>
                 <li><strong>Highest Spend Week:</strong> ${peakSpend.week} spent <strong>${fmtINR(peakSpend.spend)}</strong> but yielded ${peakSpend.regStarts} reg starts—showing diminishing returns on heavy paid bursts.</li>
                 <li><strong>Peak Registration Velocity:</strong> ${peakReg.week} hit <strong>${peakReg.regStarts} reg starts</strong> on ${fmtINR(peakReg.spend)} spend—driven by campus &amp; referral momentum.</li>
                 <li><strong>Post-Event Credit:</strong> W15 records a -₹2,500 net credit adjustment on posting date (per accounting rule).</li>
               </ul>`
      };
    }

    // Fallback helpful grounded guidance
    return {
      tag: { cls: 'tag-uncertain', text: 'Clarification Needed' },
      html: `<p>I am grounded in the live <strong>CampusFest 2025 Attendee Growth</strong> dataset (as of <strong>${snap.asOfDate}</strong>: ${t.uniqueVisitors} visitors on ${fmtINR(t.spend)} spend). Try asking:</p>
             <ul>
               <li><em>"How are we tracking against our targets?"</em></li>
               <li><em>"Which campaign has the worst CAC and why?"</em> (supports follow-ups like <em>"What if we shift ₹40,000 from it to C04?"</em>)</li>
               <li><em>"What is our CAC excluding walk-ins?"</em> or <em>"Recommend an action task"</em></li>
             </ul>`
    };
  }

  function RAW_HYGIENE() { return window.CAMPUSFEST_DATA.data_hygiene; }

  async function callGeminiIfConfigured(userQuery) {
    const key = window.APP_STATE.geminiKey;
    if (!key) return null;
    const snap = window.LIVE_SNAPSHOT;
    const summaryPayload = {
      asOfDate: snap.asOfDate,
      activeTarget: snap.activeTarget,
      totals: snap.totals,
      campaigns: snap.campaigns.map(c => ({
        id: c.id, name: c.name, owner: c.owner, spend: c.spend,
        extPeople: c.extPeople, regs: c.regs, confirmed: c.confirmed,
        cancelled: c.cancelled, waitlisted: c.waitlisted, visitors: c.visitors,
        showRatePct: Number(c.showRate.toFixed(1)), cacVisitor: Number(c.cacVis.toFixed(1)),
        optOuts: c.optOuts, optOutPct: Number(c.optOutRate.toFixed(1)), verdict: c.verdict
      })),
      openTasks: window.APP_STATE.tasks.filter(t => t.status !== 'Done'),
      note: 'Dataset covers CampusFest 2025 Attendee Growth only. Does NOT contain sponsorship cash, Beardo revenue, weather, PII emails, or causal proof.'
    };
    try {
      const resp = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(key)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{
            role: 'user',
            parts: [{
              text: `You are the CampusFest Growth Analyst Copilot. Answer strictly using this live JSON data (do not invent numbers; if data is missing like sponsorship cash or PII, explicitly say the dataset cannot answer). Keep answers crisp with bullet points.\n\nLIVE DATA:\n${JSON.stringify(summaryPayload)}\n\nQUESTION: ${userQuery}`
            }]
          }]
        })
      });
      if (!resp.ok) return null;
      const data = await resp.json();
      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!text) return null;
      return {
        tag: { cls: 'tag-evidence', text: 'Gemini 2.5 Flash (Grounded)' },
        html: text.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>').replace(/\n/g, '<br/>')
      };
    } catch (_) {
      return null;
    }
  }

  function appendMessage(role, payload) {
    const div = document.createElement('div');
    div.className = 'msg ' + (role === 'user' ? 'msg-user' : 'msg-bot');
    if (role === 'user') {
      div.textContent = payload;
    } else {
      let inner = `<span class="msg-tag ${payload.tag.cls}">${payload.tag.text}</span>` + payload.html;
      if (payload.proposal) {
        const p = payload.proposal;
        const propId = 'prop_' + Date.now();
        inner += `
          <div class="task-proposal-card" id="${propId}">
            <div><strong>Proposed Task:</strong> ${p.title}</div>
            <div style="color:#475569; margin:3px 0 6px 0;">Campaign: ${p.campaign} &bull; Owner: ${p.owner} &bull; Due: ${p.deadline}</div>
            <div style="display:flex; gap:6px;">
              <button class="btn btn-primary btn-sm confirm-task-btn">Confirm &amp; Add Task</button>
              <button class="btn btn-sm dismiss-task-btn">Dismiss</button>
            </div>
          </div>
        `;
        div.innerHTML = inner;
        setTimeout(() => {
          const card = document.getElementById(propId);
          if (!card) return;
          card.querySelector('.confirm-task-btn').addEventListener('click', () => {
            window.addGrowthTask(p);
            card.innerHTML = `<span class="pill pill-green">&#10003; Added to Task Board!</span> <span style="color:#334155;">${p.title}</span>`;
          });
          card.querySelector('.dismiss-task-btn').addEventListener('click', () => {
            card.remove();
          });
        }, 0);
      } else {
        div.innerHTML = inner;
      }
    }
    chatBox.appendChild(div);
    chatBox.scrollTop = chatBox.scrollHeight;
  }

  async function handleQuery(q) {
    if (!q.trim()) return;
    appendMessage('user', q);
    chatInput.value = '';
    let ans = await callGeminiIfConfigured(q);
    if (!ans) ans = runLocalAnalyst(q);
    appendMessage('bot', ans);
  }

  chatForm.addEventListener('submit', e => {
    e.preventDefault();
    handleQuery(chatInput.value);
  });

  document.querySelectorAll('.prompt-chip').forEach(btn => {
    btn.addEventListener('click', () => handleQuery(btn.dataset.q));
  });

  document.getElementById('toggleApiBtn').addEventListener('click', () => {
    const dr = document.getElementById('apiKeyDrawer');
    dr.style.display = dr.style.display === 'none' ? 'flex' : 'none';
    document.getElementById('geminiKeyInput').value = window.APP_STATE.geminiKey || '';
  });

  document.getElementById('saveGeminiKeyBtn').addEventListener('click', () => {
    window.APP_STATE.geminiKey = document.getElementById('geminiKeyInput').value.trim();
    localStorage.setItem('risa_campusfest_growth_center_v1', JSON.stringify(window.APP_STATE));
    document.getElementById('copilotModeBadge').textContent = window.APP_STATE.geminiKey
      ? 'Gemini 2.5 Flash Connected • Live Grounded'
      : 'Live Grounded Engine • Reads Current App State';
    document.getElementById('apiKeyDrawer').style.display = 'none';
  });

  // Initial welcome message grounded in live data
  appendMessage('bot', {
    tag: { cls: 'tag-evidence', text: 'Copilot Ready' },
    html: `<p>Connected to live <strong>CampusFest 2025</strong> state (${window.LIVE_SNAPSHOT.totals.uniqueVisitors.toLocaleString('en-IN')} verified visitors, ₹${window.LIVE_SNAPSHOT.totals.spend.toLocaleString('en-IN')} net spend).</p>
           <p style="margin-top:4px;">Ask me to diagnose bottlenecks, run budget reallocation math, propose tasks for confirmation, or test how I handle missing data.</p>`
  });
})();
