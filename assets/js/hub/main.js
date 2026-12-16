/**
 * main.js — CareLink Operations Hub dashboard (sample data, local state only).
 * The ROI tab uses the same model as the unit-tested engine/roi.js.
 */
(function () {
  'use strict';
  const { roiModel, SCENARIOS } = window.CareLink;
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function toast(t) { const e = $('#toast'); e.textContent = t; e.classList.add('show'); clearTimeout(e._t); e._t = setTimeout(() => e.classList.remove('show'), 2600); }

  /* ---------- tabs ---------- */
  function openTab(name) {
    $$('.tab').forEach(x => x.classList.toggle('active', x.dataset.tab === name));
    $$('.panel').forEach(x => x.classList.toggle('active', x.id === name));
    if (name === 'agent') { const f = $('#agentFrame'); if (!f.getAttribute('src')) f.setAttribute('src', 'agent.html'); }
  }
  $$('.tab').forEach(b => b.addEventListener('click', () => openTab(b.dataset.tab)));
  $$('[data-open-agent]').forEach(b => b.addEventListener('click', () => { openTab('agent'); $('#agent').scrollIntoView({ behavior: 'smooth' }); }));

  function tickClock() {
    const d = new Date(), m = d.getHours() * 60 + d.getMinutes();
    $('#clock').textContent = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
    $('#shiftLbl').textContent = (m >= 420 && m < 900 ? 'Morning' : m >= 900 && m < 1380 ? 'Afternoon' : 'Night') + ' shift';
  }
  tickClock(); setInterval(tickClock, 30000);

  /* ---------- sample data ---------- */
  const cases = [
    { id: 'GR-2041', title: 'VIP arrival – room preparation', dept: 'Guest Relations', room: '1102', pri: 'P1', owner: 'Maria (GR)', due: '16:30', status: 'open', ch: 'PMS',
      known: 'Special amenity requested; Housekeeping task sent.', pending: 'Final room readiness not confirmed.', commit: 'Room ready before ETA 16:30.' },
    { id: 'EN-1182', title: 'A/C – repeat complaint', dept: 'Engineering', room: '812', pri: 'P2', owner: 'Peter (technician)', due: '15:30', status: 'open', ch: 'Radio',
      known: 'Repair in progress (3rd signal in 14 days).', pending: 'Guest communication not logged.', commit: 'Call the guest by 15:30 (promised by Maria, GR).' },
    { id: 'FB-0917', title: 'Nut allergy – breakfast in room', dept: 'F&B', room: '714', pri: 'P1', owner: '', due: '08:15', status: 'open', ch: 'Chat group',
      known: 'Guest mentioned an allergy to a waiter at dinner.', pending: 'Breakfast order still contains nuts; no owner.', commit: 'Safe breakfast at 08:15.' },
    { id: 'FO-3302', title: 'Late check-out 14:00 – promised verbally', dept: 'Front Office', room: '604', pri: 'P2', owner: 'Ivaylo (FO)', due: '14:00', status: 'open', ch: 'Logbook',
      known: 'Promised by the night shift (logbook).', pending: 'HSK schedule plans cleaning at 11:00 – conflict.', commit: 'Guest stays until 14:00.' },
    { id: 'FB-0920', title: 'Restaurant – reservation clarification', dept: 'F&B', room: '905', pri: 'P3', owner: 'Nikolay (F&B)', due: '19:00', status: 'open', ch: 'Email',
      known: 'Window-table preference recorded.', pending: 'Confirmation from the restaurant.', commit: 'Confirmation to the guest by 19:00.' },
    { id: 'HK-7710', title: 'Feather-free pillows', dept: 'Housekeeping', room: '507', pri: 'P3', owner: '', due: '12:40', status: 'open', ch: 'Guest app',
      known: 'Request from the guest app; guest is allergic.', pending: 'No owner.', commit: 'Delivery by 12:40.' },
  ];
  const ROLE_DEPTS = { 'Front Office': ['Front Office', 'Guest Relations'], 'Guest Relations': ['Guest Relations'], Housekeeping: ['Housekeeping'], Engineering: ['Engineering'], 'F&B': ['F&B'], 'Duty Manager': null };
  const STAFF = ['Maria (GR)', 'Ivaylo (FO)', 'Desislava (HSK)', 'Peter (technician)', 'Nikolay (F&B)', 'Elena (Duty Manager)'];
  const acks = {};
  const ORDER = { P1: 0, P2: 1, P3: 2 };

  /* ---------- render ---------- */
  function render() {
    const open = cases.filter(c => c.status !== 'done'), p1 = open.filter(c => c.pri === 'P1').length;
    $('#kOpen').textContent = open.length;
    $('#kOpenSub').textContent = p1 ? `${p1} need immediate attention` : 'no P1'; $('#kOpenSub').className = p1 ? 'warn' : '';
    const own = open.filter(c => c.owner).length, pct = open.length ? Math.round(own / open.length * 100) : 100;
    $('#kOwner').textContent = pct + '%'; $('#kOwnerSub').textContent = `${open.length - own} without owner`; $('#kOwnerSub').className = open.length - own ? 'warn' : '';
    $('#kProm').textContent = open.filter(c => c.commit).length; $('#kPromSub').textContent = 'tracked by Commitment Tracker';
    $('#kReady').textContent = pct + '%'; $('#kReadySub').textContent = `${open.length - own} records to review before the shift`;

    const top = open.slice().sort((a, b) => ORDER[a.pri] - ORDER[b.pri]).slice(0, 3);
    $('#attention').innerHTML = top.map(c => `<div class="case"><div><b>${esc(c.title)}</b><small class="muted">${esc(c.dept)} · room ${c.room} · due ${c.due}</small><div class="muted">${esc(c.pending)}</div></div><span class="pill ${c.pri}">${c.pri}</span></div>`).join('') || '<p class="muted">No open cases. 🎉</p>';
    $('#briefIntro').textContent = open.length ? `${Math.min(3, open.length)} items need attention before the next shift:` : 'Everything has been handed over.';
    $('#brief').innerHTML = top.map(c => `<li>${esc(c.commit)} ${c.owner ? '' : '<b class="warn">– assign an owner</b>'}</li>`).join('');

    const fd = $('#fDept').value, fp = $('#fPri').value, fs = $('#fStat').value;
    const list = cases.filter(c => (!fd || c.dept === fd) && (!fp || c.pri === fp) && (!fs || (fs === 'open' ? c.status !== 'done' : c.status === 'done')))
      .sort((a, b) => (a.status === 'done') - (b.status === 'done') || ORDER[a.pri] - ORDER[b.pri]);
    $('#caseBoard').innerHTML = list.map(c => `<div class="case"><div><b>${esc(c.title)} · ${c.id}</b><small class="muted">${esc(c.dept)} · room ${c.room} · due ${c.due} · source: ${esc(c.ch)}</small>
      <div>${esc(c.known)} <span class="muted">Waiting for: ${esc(c.pending)}</span></div>
      <div class="row top-gap-sm"><select class="inline" aria-label="Owner of ${c.id}" data-assign="${c.id}" ${c.status === 'done' ? 'disabled' : ''}><option value="">— no owner —</option>${STAFF.map(o => `<option ${o === c.owner ? 'selected' : ''}>${o}</option>`).join('')}</select></div></div>
      <div class="right"><span class="pill ${c.status === 'done' ? 'done' : c.pri}">${c.status === 'done' ? 'Confirmed' : c.pri}</span><br><button class="action secondary" data-close="${c.id}" ${c.status === 'done' ? 'disabled' : ''}>${c.status === 'done' ? 'Closed' : 'Confirm completion'}</button></div></div>`).join('') || '<p class="muted">No cases for this filter.</p>';

    const sel = $('#hoCase'), cur = sel.value;
    sel.innerHTML = cases.map(c => `<option value="${c.id}">${c.id} – ${esc(c.title)}${c.status === 'done' ? ' (closed)' : ''}</option>`).join('');
    if (cur) sel.value = cur;
    renderRole(); renderInsights();
  }

  function renderRole() {
    const c = cases.find(x => x.id === $('#hoCase').value) || cases[0], role = $('#role').value, rel = ROLE_DEPTS[role];
    const mine = !rel || rel.includes(c.dept);
    let next;
    if (c.status === 'done') next = 'The case is closed. For information only.';
    else if (role === 'Duty Manager') next = c.pri === 'P1' ? `Watch the deadline ${c.due}. Escalate if there is no confirmation 15 min before it.` : 'Monitoring only; step in on escalation.';
    else if (mine) next = `Your department is responsible. ${c.commit} ${c.owner ? 'Owner: ' + c.owner + '.' : 'Assign an owner now.'}`;
    else next = `No confirmed action for ${role}. Do not create a task by assumption – check whether a linked ticket exists to avoid duplicates.`;
    $('#roleOutput').innerHTML = `<div class="field"><small>Confirmed / known</small><b>${esc(mine || role === 'Duty Manager' ? c.known : 'The case belongs to ' + c.dept + '; your department is informed only.')}</b></div>
      <div class="field low"><small>Unconfirmed / waiting</small><b>${esc(c.pending)}</b></div>
      <div class="field"><small>Next action for ${esc(role)}</small><b>${esc(next)}</b></div>`;
    const k = c.id + '|' + role;
    $('#ackInfo').textContent = acks[k] ? 'Accepted at ' + acks[k] : 'The receiving shift must acknowledge within 15 min.';
    $('#ackBtn').disabled = !!acks[k];
  }

  function renderInsights() {
    const open = cases.filter(c => c.status !== 'done'), n = cases.length || 1;
    const sig = [['Tasks without an owner', open.filter(c => !c.owner).length, 'Assign before the end of the shift'],
      ['P1 cases', open.filter(c => c.pri === 'P1').length, 'Owner within 5 min, action within 15 min'],
      ['Conflicting statuses', open.filter(c => /conflict/.test(c.pending)).length, 'Never auto-resolved – review'],
      ['Recurring pattern', 'HVAC 812', '3 signals in 14 days – preventive repair']];
    $('#sig').innerHTML = sig.map(x => `<div class="card"><h3>${x[0]}</h3><strong class="sig">${x[1]}</strong><div class="bar"><i style="width:${typeof x[1] === 'number' ? Math.min(100, x[1] / n * 100) : 65}%"></i></div><small class="muted">${x[2]}</small></div>`).join('');
    const ch = {}; cases.forEach(c => ch[c.ch] = (ch[c.ch] || 0) + 1);
    const max = Math.max(...Object.values(ch));
    $('#channels').innerHTML = Object.entries(ch).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<div class="row"><span class="chlabel">${esc(k)}</span><div class="bar chbar"><i style="width:${v / max * 100}%"></i></div><b>${v}</b></div>`).join('');
  }

  /* ---------- handlers ---------- */
  $('#hoCase').onchange = renderRole; $('#role').onchange = renderRole;
  $('#ackBtn').onclick = () => { acks[$('#hoCase').value + '|' + $('#role').value] = $('#clock').textContent; renderRole(); toast('Handover accepted. Recorded in the audit trail.'); };
  ['#fDept', '#fPri', '#fStat'].forEach(s => $(s).onchange = render);
  [...new Set(cases.map(c => c.dept))].forEach(d => $('#fDept').insertAdjacentHTML('beforeend', `<option>${esc(d)}</option>`));
  document.addEventListener('change', e => {
    const id = e.target.dataset && e.target.dataset.assign; if (!id) return;
    const c = cases.find(x => x.id === id); c.owner = e.target.value;
    toast(c.owner ? `${c.owner} is now the owner of ${id}` : `${id} has no owner`); render();
  });
  document.addEventListener('click', e => {
    const id = e.target.dataset && e.target.dataset.close; if (!id) return;
    const c = cases.find(x => x.id === id);
    if (!c.owner) { toast('Assign an owner first – no owner, no closing.'); return; }
    c.status = 'done'; c.pending = '—'; toast(`${id} confirmed and closed. The agent will remind the team to inform the guest.`); render();
  });

  /* ---------- AI extraction (rule-based simulation) ---------- */
  const SAMPLES = {
    voice: 'Voice note: At 15:00 Engineering said the A/C repair in room 812 is still in progress. We promised the guest a call by 15:30. Please make sure the next shift follows up.',
    allergy: 'The waiter said the guest in 714 is allergic to nuts. Breakfast in the room is ordered for tomorrow at 08:15.',
    repeat: 'Voice note: The guest in room 309 complained again that the shower is leaking. We promised a call by 18:00. Please ask the night shift to follow up.',
  };
  $$('[data-ex]').forEach(b => b.onclick = () => { $('#note').value = SAMPLES[b.dataset.ex]; });
  let last = null;
  function extract() {
    const raw = $('#note').value, t = raw.toLowerCase();
    const room = (t.match(/(?:room|in|стая|от)\s*(\d{3,4})\b/) || t.match(/\b(\d{3,4})\b(?![:.]\d)/) || [])[1];
    let time = null;
    const m = t.match(/(?:until|by|before|до|преди)\s*(\d{1,2})[:.](\d{2})/) || t.match(/(?:at|в)\s*(\d{1,2})[:.](\d{2})/) || t.match(/\b(\d{1,2})[:.](\d{2})\b/);
    if (m) time = m[1].padStart(2, '0') + ':' + m[2];
    else { const p = t.match(/(?:at|by|before|до|в)\s*(\d{1,2})\s*(pm|am)/); if (p) { let h = +p[1]; if (p[2] === 'pm' && h < 12) h += 12; time = String(h).padStart(2, '0') + ':00'; } }
    const dept = /a\/c|hvac|shower|leak|engineering|repair|климатик|душ|теч|ремонт/.test(t) ? 'Engineering' : /allerg|breakfast|restaurant|f&b|алерг|закуск|ресторант/.test(t) ? 'F&B' : /housekeeping|cleaning|amenity|towel|почист|кърп/.test(t) ? 'Housekeeping' : 'Front Office / Guest Relations';
    const allergy = /allerg|алерг/.test(t), complaint = /complain|оплак|leak|теч/.test(t), repeat = /again|още|отново|пак /.test(t), vip = /\bvip\b|globalist/.test(t);
    const commit = /promis|обещ|will call/.test(t) ? 'Promise to the guest – tracked with a deadline' : /confirm|update|потвърд/.test(t) ? 'Confirmation / update needed' : 'No explicit commitment found';
    const status = /not confirmed|pending|in progress|не е потвърд|в процес|чака/.test(t) ? 'Awaiting confirmation' : 'Unclear – needs review';
    const intent = allergy ? 'Safety – allergy' : complaint ? (repeat ? 'Repeat complaint' : 'Complaint') : /arriv|arrival|пристиг/.test(t) ? 'Arrival / preparation' : 'Operational follow-up';
    const pri = allergy ? 'P1' : (vip || repeat) ? 'P2' : 'P3';
    const tomorrow = /tomorrow|утре/.test(t);
    const shift = time ? (() => { const h = +time.slice(0, 2); return h >= 7 && h < 15 ? 'Morning' : h >= 15 && h < 23 ? 'Afternoon' : 'Night'; })() : 'Current';
    const hot = time && /^(15:[0-4]\d|23:[0-4]\d|07:[0-4]\d)$/.test(time) ? ' – "hot border": warm handover' : '';
    const vals = [['Room', room || 'Not found', !room], ['Department', dept], ['Intent', intent], ['Time / deadline', (time || 'Not found') + (tomorrow ? ' (tomorrow)' : ''), !time],
      ['Commitment', commit], ['Current status', status, status.startsWith('Unclear')], ['Priority', pri], ['Follow-up shift', shift + ' shift' + hot]];
    $('#fields').innerHTML = vals.map(x => `<div class="field ${x[2] ? 'low' : ''}"><small>${x[0]}</small><b>${esc(x[1])}</b></div>`).join('');
    const lows = vals.filter(x => x[2]).length;
    $('#confidence').textContent = `Illustrative confidence: ${lows ? 'medium – ' + lows + ' field(s) flagged for manual review' : 'high'}. The system shows the source and asks for confirmation of every ambiguous field.`;
    $('#extractResult').classList.add('show');
    last = { room, dept, intent, time, commit, pri, raw };
  }
  $('#exBtn').onclick = extract;
  $('#discardBtn').onclick = () => $('#extractResult').classList.remove('show');
  $('#approveBtn').onclick = () => {
    if (!last) return;
    const d = last.dept.split(' /')[0];
    cases.unshift({ id: 'NEW-' + String(cases.length + 1).padStart(3, '0'), title: last.intent, dept: d, room: last.room || '—', pri: last.pri, owner: '', due: last.time || '—', status: 'open', ch: 'AI extraction',
      known: last.raw.slice(0, 90) + '…', pending: 'Owner and confirmation.', commit: last.commit });
    if (![...$('#fDept').options].some(o => o.value === d)) $('#fDept').insertAdjacentHTML('beforeend', `<option>${esc(d)}</option>`);
    $('#extractResult').classList.remove('show'); render(); toast('Case created after your approval – see "Live cases".');
  };

  /* ---------- ROI calculator ---------- */
  const SLIDERS = { sMin: 'minutes', sReal: 'realisation', sPrev: 'prevented', sOoo: 'oooNights', sHire: 'hires', sLoy: 'loyal' };
  const PCT = new Set(['sReal', 'sPrev']);
  let hireHours = 6;
  const eur = v => (v < 0 ? '−' : '') + '€' + Math.round(Math.abs(v)).toLocaleString('en-GB');
  function roi() {
    const p = { hireHours };
    for (const [id, key] of Object.entries(SLIDERS)) { const v = +$('#' + id).value; p[key] = PCT.has(id) ? v / 100 : v; }
    $('#vMin').textContent = p.minutes + ' min'; $('#vReal').textContent = Math.round(p.realisation * 100) + '%'; $('#vPrev').textContent = Math.round(p.prevented * 100) + '%';
    $('#vOoo').textContent = p.oooNights; $('#vHire').textContent = p.hires; $('#vLoy').textContent = p.loyal;
    const stage = $('#wave2').checked ? 'wave2' : 'pilot', m = roiModel(p, stage);
    $('#rROI').textContent = (m.roiPct < 0 ? '−' : '') + Math.abs(m.roiPct).toFixed(1) + '%'; $('#rROI').className = 'big' + (m.roiPct < 0 ? ' neg' : '');
    $('#rNet').textContent = eur(m.net); $('#rPB').textContent = m.payback === null ? '> 3 yrs' : m.payback.toFixed(1) + ' yrs';
    const d = m.drivers;
    $('#rTbl').innerHTML = [['A. Time released', d.time], ['B. Avoided service-recovery cost', d.recovery], ['C. Avoided out-of-order nights', d.outOfOrder], ['D. Faster onboarding', d.onboarding], ['E. Retained loyal guests', d.loyalty]]
      .map(x => `<tr><td>${x[0]}</td><td class="n">${eur(x[1])}</td></tr>`).join('') +
      `<tr class="total"><td>Annual benefit (full adoption)</td><td class="n">${eur(m.full)}</td></tr><tr><td>3-year benefit (ramp ${m.ramp.map(x => x * 100).join('/')}%)</td><td class="n">${eur(m.total)}</td></tr><tr><td>3-year TCO (${eur(m.capex)} + 3 × ${eur(m.opex)})</td><td class="n">${eur(m.tco)}</td></tr>`;
    $('#rNote').innerHTML = `Each minute per employee per day ≈ <b>${eur(50 * 230 * 18 / 60 * p.realisation)}</b> of real benefit per year. Excluded upside: +0.5% ADR ≈ <b>€73,900</b> per year (reputation, Cornell 2012). ${stage === 'wave2' ? 'A wave-2 hotel reuses the integrations built in the pilot.' : 'The pilot carries the full build cost. Tick "Wave-2 hotel" to see scaling economics.'}`;
  }
  $$('#roi input').forEach(i => i.addEventListener('input', roi));
  $$('[data-sc]').forEach(b => b.onclick = () => {
    const s = SCENARIOS[b.dataset.sc];
    $('#sMin').value = s.minutes; $('#sReal').value = s.realisation * 100; $('#sPrev').value = s.prevented * 100;
    $('#sOoo').value = s.oooNights; $('#sHire').value = s.hires; $('#sLoy').value = s.loyal; hireHours = s.hireHours; roi();
  });

  render(); roi();
})();
