/**
 * ui.js — DOM layer of the CareLink live demo.
 * Renders the agent state; all business logic lives in engine/agent.js.
 */
(function () {
  'use strict';
  const { CareLinkAgent, EVENTS, DEPARTMENTS, fmt, shiftOf } = window.CareLink;
  const $ = s => document.querySelector(s);
  const $$ = s => [...document.querySelectorAll(s)];
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  let playing = false, timer = null, filter = 'all';

  const agent = new CareLinkAgent(EVENTS, (type, payload) => {
    switch (type) {
      case 'feed': addFeed(payload); break;
      case 'think': showThink(payload.ev, payload.res); break;
      case 'log': renderLog(); break;
      case 'toast': toast(payload); break;
      case 'pause':
        if ($('#autoPause').checked && playing) {
          pause();
          toast(payload === 'p1' ? '⏸ Paused: new P1 case – see "Agent reasoning" and Manager Copilot.'
                                 : '⏸ Shift change – accept the handovers (tab "Shift handover").');
          if (payload === 'shift') openTab('handover');
        }
        break;
      case 'changed': renderAll(); break;
    }
  });
  const S = () => agent.state;

  /* ---------- feed & reasoning ---------- */
  function addFeed(ev) {
    const f = $('#feed');
    if (f.querySelector('.empty')) f.innerHTML = '';
    const d = document.createElement('div');
    d.className = 'ev' + (ev.agent ? ' agent' : '');
    d.innerHTML = `<div class="meta"><span class="ch">${esc(ev.ch)}</span><span>${fmt(ev.t)} · ${esc(ev.who)}</span></div><p>${esc(ev.text)}</p>`;
    f.prepend(d);
    $('#evCount').textContent = f.querySelectorAll('.ev').length + ' messages';
  }

  function stepHtml(s, i) {
    let body = '';
    if (s.text) body += `<div class="d">${esc(s.text)}</div>`;
    if (s.priority) body = `<div class="d"><span class="pb ${s.priority}">${s.priority}</span> ${esc(s.text)}</div>`;
    if (s.chips) body += `<div class="d">${s.chips.map(c => `<span class="chip ${c.tone || ''}">${esc(c.label)}</span>`).join('')}</div>`;
    if (s.rules) body += `<div class="why">${s.rules.map(esc).join('<br>')}</div>`;
    if (s.items) body += `<ul>${s.items.map(a => `<li>${esc(a)}</li>`).join('')}</ul>`;
    if (s.why && !s.rules) body += `<div class="why">${esc(s.why)}</div>`;
    return `<div class="step" data-i="${i}"><div class="n">${i + 1}</div><div><b>${s.title}</b>${body}</div></div>`;
  }

  function showThink(ev, res) {
    $('#thinkFor').textContent = fmt(ev.t) + ' · ' + ev.ch;
    const box = $('#think');
    box.innerHTML = res.steps.map(stepHtml).join('');
    [...box.children].forEach((el, i) => setTimeout(() => el.classList.add('on'), 120 + i * 260 / (+$('#speed').value)));
  }

  /* ---------- cases ---------- */
  function dueText(c) {
    if (c.deadline == null) return '';
    const d = c.deadline - S().now;
    if (c.status === 'done') return `deadline ${fmt(c.deadline)}`;
    if (c.waiting) return `<span class="due ok">ETA ${fmt(c.deadline)} · room ready</span>`;
    if (d < 0) return `<span class="due late">overdue by ${-d} min</span>`;
    const left = d >= 60 ? `${Math.floor(d / 60)} h ${d % 60} min` : `${d} min`;
    return `<span class="due ${d <= 30 ? 'soon' : ''}">${fmt(c.deadline)}${c.deadline >= 1440 ? ' tomorrow' : ''} · in ${left}</span>`;
  }

  function renderCases() {
    const order = { P1: 0, P2: 1, P3: 2, P4: 3 };
    let list = S().cases.slice().sort((a, b) =>
      (a.status === 'done') - (b.status === 'done') || order[a.priority] - order[b.priority] || ((a.deadline ?? 9e9) - (b.deadline ?? 9e9)));
    if (filter === 'P1' || filter === 'P2') list = list.filter(c => c.priority === filter && c.status !== 'done');
    if (filter === 'open') list = list.filter(c => c.status !== 'done');
    if (filter === 'done') list = list.filter(c => c.status === 'done');
    const box = $('#cases');
    if (!list.length) { box.innerHTML = '<div class="empty">No cases for this filter.</div>'; return; }
    box.innerHTML = list.map(c => {
      const done = c.status === 'done';
      return `<div class="case ${done ? 'done' : c.priority}">
        <div class="top"><div><div class="t">${esc(c.title)}</div><div class="info">${c.id} · ${c.room ? 'room ' + c.room + ' · ' : ''}${esc(c.guest)} · ${DEPARTMENTS[c.dept]}</div></div>
          <span class="pb ${done ? 'done' : c.priority}">${done ? 'CLOSED' : c.priority}</span></div>
        <div class="info">👤 <b>${esc(c.owner || '—')}</b> · ${c.shift ? c.shift.name + ' shift' : ''} ${c.deadline != null ? ' · ⏱ ' + dueText(c) : ''}</div>
        ${c.conflict ? `<div class="info">${c.conflictResolved ? '✅' : '⚠️'} ${esc(c.conflict)}</div>` : ''}
        ${c.commits.map(k => `<div class="info">${k.done ? '✅' : '🤝'} ${esc(k.text)}</div>`).join('')}
        ${c.notes.slice(-2).map(n => `<div class="info muted">• ${esc(n)}</div>`).join('')}
        <div class="info muted">Sources: ${[...new Set(c.sources.map(s => s.ch))].map(esc).join(' · ')}</div>
        <div class="btns">
          ${done ? '' : `<button class="act sec" data-act="take" data-id="${c.id}" ${c.ownerAt ? 'disabled' : ''}>${c.ownerAt ? 'Taken' : 'Take'}</button><button class="act ok" data-act="done" data-id="${c.id}">Done</button>`}
          <button class="act sec" data-act="timeline" data-id="${c.id}">Timeline</button></div>
      </div>`;
    }).join('');
  }

  function showTimeline(id) {
    const c = S().cases.find(x => x.id === id);
    if (!c) return;
    $('#thinkFor').textContent = 'Timeline of ' + c.id;
    $('#think').innerHTML =
      `<div class="step on"><div class="n">⌚</div><div><b>Guest Journey Timeline – ${esc(c.title)}</b><div class="why">Every field has a source and a timestamp. Unconfirmed items are shown as unconfirmed.</div></div></div>` +
      c.sources.map(s => `<div class="step on"><div class="n">${fmt(s.t).slice(0, 2)}</div><div><b>${fmt(s.t)} · ${esc(s.ch)}</b><div class="d">${esc(s.text)}</div><div class="why">${esc(s.who)}</div></div></div>`).join('') +
      c.notes.map(n => `<div class="step on"><div class="n">•</div><div class="d">${esc(n)}</div></div>`).join('');
  }

  /* ---------- KPIs ---------- */
  function renderKPIs() {
    const st = S(), open = st.cases.filter(c => c.status !== 'done');
    $('#kOpen').textContent = open.length;
    $('#kOpenSub').textContent = st.cases.length ? `${st.cases.length - open.length} closed` : '';
    $('#kP1').textContent = open.filter(c => c.priority === 'P1').length;
    const { ok, late } = st.promises, total = st.cases.reduce((a, c) => a + c.commits.length, 0);
    $('#kProm').textContent = (ok + late) ? Math.round(ok / (ok + late) * 100) + '%' : '–';
    $('#kPromSub').textContent = `${ok} on time · ${late} overdue · ${total} total`;
    $('#kOwn').textContent = st.ownTimes.length ? Math.round(st.ownTimes.reduce((a, b) => a + b, 0) / st.ownTimes.length) : '–';
    $('#kConf').textContent = st.conflicts;
    $('#kAck').textContent = st.acks.total ? Math.round(st.acks.ok / st.acks.total * 100) + '%' : '–';
    $('#kAckSub').textContent = st.acks.total ? `${st.acks.ok}/${st.acks.total} within 15 min` : 'waiting for 15:00';
  }

  /* ---------- lower panels ---------- */
  function renderCopilot() {
    const st = S();
    st.suggestions.forEach(s => {                       // solved by the team before approval
      const c = st.cases.find(x => x.id === s.caseId);
      if (s.chosen == null && c && c.status === 'done' && s.id !== 'anniv') s.chosen = -2;
    });
    $('#bCop').textContent = st.suggestions.filter(s => s.chosen == null).length;
    if (!st.suggestions.length) return;
    const status = s => s.chosen == null ? '<span class="chip amber">awaiting decision</span>'
      : s.chosen === -2 ? '<span class="chip green">solved by the team before approval</span>'
      : s.chosen < 0 ? '<span class="chip">rejected</span>' : '<span class="chip green">approved</span>';
    $('#copilot').innerHTML = st.suggestions.map(s => `<div class="sugg"><h4>${esc(s.title)} <span class="chip">${s.caseId}</span> ${status(s)}</h4><div class="why">${esc(s.ctx)}</div>
      <div class="opts">${s.options.map((o, i) => `<div class="opt ${s.chosen === i ? 'chosen' : ''}"><b>${esc(o.t)}</b><span>${esc(o.d)}</span><span class="sop">📘 ${esc(o.sop)}</span>${s.chosen == null ? `<button class="act" data-act="choose" data-id="${s.id}" data-i="${i}">Approve</button>` : ''}</div>`).join('')}</div>
      ${s.chosen == null ? `<div class="top-gap-sm"><button class="act sec" data-act="reject" data-id="${s.id}">None of these – I will decide</button></div>` : ''}</div>`).join('') +
      '<div class="notice">The agent only suggests. Compensation, room moves and profile entries are approved by a person within their authority.</div>';
  }

  function renderHandover() {
    const st = S();
    $('#bHo').textContent = st.handovers.filter(h => !h.ack).length;
    if (!st.handovers.length) return;
    $('#handover').innerHTML = '<div class="ho">' + st.handovers.slice().reverse().map(h => {
      const cs = h.list.map(id => st.cases.find(c => c.id === id)).filter(Boolean);
      return `<div class="hocard ${h.ack ? 'ack' : ''}"><h4>${esc(DEPARTMENTS[h.dept])} → ${esc(h.to)}</h4>
        <div class="why">${esc(h.from)} → ${esc(h.shift)} shift · generated ${fmt(h.at)} · acknowledge by ${fmt(h.due)}</div>
        <ul>${cs.map(c => `<li><span class="pb ${c.status === 'done' ? 'done' : c.priority}">${c.status === 'done' ? '✓' : c.priority}</span> <b>${esc(c.title)}</b><br>
          <span class="why">Confirmed: ${c.sources.length} source(s). ${c.conflict && !c.conflictResolved ? 'Unconfirmed / conflict: ' + esc(c.conflict) + ' ' : ''}Next action${c.deadline != null ? ' by ' + fmt(c.deadline) : ''}: ${c.commits.filter(k => !k.done).map(k => esc(k.text)).join('; ') || 'monitor and close'}. ${c.warm ? '🤝 warm handover' : ''}</span></li>`).join('')}</ul>
        ${h.ack ? `<span class="chip green">Accepted ${fmt(h.ackAt)}${h.ackAt > h.due ? ' (late)' : ''}</span>` : `<button class="act ok" data-act="ack" data-id="${h.id}">Accept</button> ${h.escalated ? '<span class="chip red">escalated</span>' : ''}`}</div>`;
    }).join('') + '</div>';
  }

  function renderMemory() {
    const st = S();
    $('#bMem').textContent = st.memory.filter(m => m.status === 'pending').length;
    if (!st.memory.length) return;
    const badge = m => m.status === 'saved' ? '<span class="chip green">saved to profile</span>' : m.status === 'declined' ? '<span class="chip">not stored</span>' : '<span class="chip amber">awaiting consent</span>';
    $('#memory').innerHTML = `<table class="mem"><tr><th>Guest / room</th><th>Learned</th><th>Source</th><th>Status</th><th></th></tr>${st.memory.map((m, i) =>
      `<tr><td>${esc(m.guest)}<br><span class="why">room ${m.room}</span></td><td>${esc(m.item)}</td><td>${esc(m.src)} · ${fmt(m.t)}</td><td>${badge(m)}</td>
      <td>${m.status === 'pending' ? `<button class="act ok" data-act="consent" data-i="${i}" data-v="1">Guest agrees</button> <button class="act sec" data-act="consent" data-i="${i}" data-v="0">Decline</button>` : ''}</td></tr>`).join('')}</table>
      <div class="notice">Health data (allergies) is a special category under GDPR. It is stored only with explicit consent and is visible only to the roles that need it. At the next arrival the agent includes it in the pre-arrival briefing.</div>`;
  }

  function renderPatterns() {
    const st = S(), eng = st.cases.filter(c => c.dept === 'ENG').length;
    const h812 = st.history['812'].length + (st.cases.some(c => c.room === '812') ? 1 : 0);
    const ch = {};
    st.cases.forEach(c => c.sources.forEach(s => { const k = s.ch.split(' –')[0].split(' (')[0]; ch[k] = (ch[k] || 0) + 1; }));
    const rows = Object.entries(ch).sort((a, b) => b[1] - a[1]), max = rows.length ? rows[0][1] : 1;
    $('#patterns').innerHTML = `<div class="ho">
      <div class="hocard"><h4>Recurring defect</h4><b>Room 812 – A/C: ${h812} signals in 14 days</b><div class="why">${st.history['812'].map(x => esc(x.when + ': ' + x.text)).join('<br>')}</div>
        <div class="top-gap-sm">Recommendation: replace the compressor instead of a 4th restart. Prevents ≈ 2–3 complaints and 1–2 out-of-order nights per quarter.</div></div>
      <div class="hocard"><h4>Where information comes from today</h4>${rows.length ? rows.map(([k, v]) => `<div class="barrow"><span>${esc(k)}</span><i style="width:${v / max * 140}px"></i><b>${v}</b></div>`).join('') + '<div class="why">Most signals do not come from the PMS. That is why the agent listens to all channels.</div>' : '<span class="why">No data yet.</span>'}</div>
      <div class="hocard"><h4>Where time is lost</h4>Promises given verbally or in the logbook: <b>${st.cases.filter(c => c.sources.some(s => /Logbook|Radio/.test(s.ch))).length}</b> cases.<br>Conflicts between systems: <b>${st.conflicts}</b>.<br>Engineering cases today: <b>${eng}</b>.
        <div class="why top-gap-sm">The weekly GM report summarises trends by department, floor and equipment. It uses aggregated data only and never evaluates employees.</div></div></div>`;
  }

  function renderLog() {
    $('#log').innerHTML = S().log.slice().reverse().map(e => `<div class="${e.cls}">[${fmt(e.t)}] ${esc(e.text)}</div>`).join('');
  }

  function renderClock() {
    const sh = shiftOf(S().now);
    $('#clock').textContent = fmt(S().now);
    $('#shiftBadge').textContent = `${sh.name} shift (${fmt(sh.start)}–${fmt(sh.end)})`;
  }

  function renderAll() { renderClock(); renderCases(); renderKPIs(); renderCopilot(); renderHandover(); renderMemory(); renderPatterns(); }

  /* ---------- controls ---------- */
  function toast(t) {
    const el = $('#toast'); el.textContent = t; el.classList.add('show');
    clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('show'), 3200);
  }
  function openTab(p) {
    $$('.tab').forEach(b => b.classList.toggle('on', b.dataset.p === p));
    $$('.panel').forEach(x => x.classList.toggle('on', x.id === 'p-' + p));
  }
  function play() {
    if (agent.finished) return;
    playing = true; $('#playBtn').textContent = '⏸ Pause';
    clearInterval(timer); timer = setInterval(() => { agent.tick(); if (agent.finished) stop(); }, 160 / +$('#speed').value);
  }
  function pause() { playing = false; $('#playBtn').textContent = '▶ Resume'; clearInterval(timer); }
  function stop() { pause(); $('#playBtn').textContent = '✓ Finished'; }

  $('#playBtn').onclick = () => playing ? pause() : play();
  $('#speed').onchange = () => { if (playing) play(); };
  $('#nextBtn').onclick = () => agent.skipToNextEvent();
  $('#resetBtn').onclick = () => {
    pause(); agent.reset();
    $('#feed').innerHTML = '<div class="empty">Press "Start". The shift begins at 06:25.</div>';
    $('#think').innerHTML = '<div class="empty">You will see the agent\'s steps here.</div>';
    $('#thinkFor').textContent = 'waiting for an event';
    $('#copilot').innerHTML = '<div class="empty">The agent suggests options for P1/P2 cases.</div>';
    $('#handover').innerHTML = '<div class="empty">A handover is generated at 15:00 and 23:00.</div>';
    $('#memory').innerHTML = '<div class="empty">No learned preferences yet.</div>';
    $('#log').innerHTML = ''; $('#evCount').textContent = '0 messages'; $('#playBtn').textContent = '▶ Start';
    renderAll();
  };
  $('#filters').onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    filter = b.dataset.f; $$('#filters button').forEach(x => x.classList.toggle('on', x === b)); renderCases();
  };
  $$('.tab').forEach(b => b.onclick = () => openTab(b.dataset.p));
  $$('[data-ex]').forEach(b => b.onclick = () => { $('#cText').value = b.dataset.ex; });
  $('#cSend').onclick = () => {
    const text = $('#cText').value.trim(); if (!text) return;
    const ev = { t: S().now, ch: $('#cChan').value, who: 'You (demo)', text };
    addFeed(ev);
    const res = agent.ingest(ev);
    showThink(ev, res);
    if (res.c) agent._log(`${fmt(S().now)} (manual) ${res.c.id} ${res.c.priority} → ${res.c.owner}`, res.c.priority === 'P1' ? 'w' : '');
    renderAll();
  };
  $('#hoNow').onclick = () => agent.generateHandover(true);

  // Event delegation for buttons rendered dynamically.
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const { act, id } = b.dataset;
    if (act === 'take') agent.takeCase(id);
    else if (act === 'done') agent.completeCase(id);
    else if (act === 'timeline') showTimeline(id);
    else if (act === 'choose') agent.chooseOption(id, +b.dataset.i);
    else if (act === 'reject') agent.rejectSuggestion(id);
    else if (act === 'ack') agent.acknowledgeHandover(id);
    else if (act === 'consent') agent.setConsent(+b.dataset.i, b.dataset.v === '1');
  });

  renderAll();
})();
