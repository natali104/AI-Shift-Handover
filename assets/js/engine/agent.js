/**
 * agent.js — CareLink agent core (no DOM).
 *
 * Pipeline per incoming message:
 *   Observe → Extract → Link (Case Builder) → Prioritise → Route → Act
 *
 * The core is framework-free and communicates with the UI through an `emit`
 * callback: 'feed' | 'think' | 'log' | 'toast' | 'pause' | 'changed'.
 * It never performs actions with business impact on its own: compensations,
 * room moves and profile writes are only *suggested* (Manager Copilot) and
 * need a human decision.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./shifts'), require('./nlp'), require('./scoring'), require('./scenario'));
  } else {
    root.CareLink = Object.assign(root.CareLink || {}, factory(root.CareLink, root.CareLink, root.CareLink, root.CareLink));
  }
})(typeof self !== 'undefined' ? self : globalThis, function (shifts, nlp, scoring, scenario) {
  'use strict';
  const { SHIFTS, ROSTER, DEPARTMENTS, fmt, shiftOf, nextShift, route } = shifts;
  const { parse } = nlp;
  const { score } = scoring;
  const { PLAYBOOK, ANNIVERSARY_SUGGESTION, HISTORY } = scenario;

  const START = 385;          // 06:25
  const END = 1395;           // 23:15
  const ACCEPT_MINUTES = { P1: 3, P2: 7, P3: 15, P4: 30 };   // simulated phone acceptance
  const HANDOVER_ACK_WINDOW = 15;

  class CareLinkAgent {
    constructor(events, emit) {
      this.events = events;
      this.emit = emit || (() => {});
      this.reset();
    }

    reset() {
      this.state = {
        now: START, cases: [], seq: 100, log: [], suggestions: [], memory: [], handovers: [],
        conflicts: 0, promises: { ok: 0, late: 0 }, ownTimes: [], acks: { total: 0, ok: 0 },
        lastShift: 'morning', pending: this.events.map(e => ({ ...e, done: false })),
        history: JSON.parse(JSON.stringify(HISTORY)),
      };
    }

    get finished() { return this.state.now >= END; }

    /* ------------------------------------------------------------------ */
    /* time                                                               */
    /* ------------------------------------------------------------------ */

    /** Advances simulated time by one minute and runs timers and due events. */
    tick() {
      const S = this.state;
      S.now += 1;
      this._checkTimers();
      for (const ev of S.pending) if (!ev.done && ev.t <= S.now) { ev.done = true; this.deliver(ev); }
      if (S.now >= END) this._log('End of simulation. The night shift has taken over.', 'a');
      this.emit('changed');
    }

    /** Jumps to the next scripted event (or the end of the shift). */
    skipToNextEvent() {
      const S = this.state;
      const next = S.pending.find(e => !e.done);
      const target = next ? next.t : END;
      while (S.now < target) { S.now += 1; this._checkTimers(); }
      for (const ev of S.pending) if (!ev.done && ev.t <= S.now) { ev.done = true; this.deliver(ev); }
      this.emit('changed');
    }

    /* ------------------------------------------------------------------ */
    /* ingestion pipeline                                                 */
    /* ------------------------------------------------------------------ */

    deliver(ev) {
      this.emit('feed', ev);
      const res = this.ingest(ev);
      this.emit('think', { ev, res });
      if (res.c) this._log(`${fmt(ev.t)} ${res.c.id} ${res.c.priority} → ${res.c.owner}`, res.c.priority === 'P1' ? 'w' : '');
      if (res.c && res.c.priority === 'P1') this.emit('pause', 'p1');
      this.emit('changed');
      return res;
    }

    /** Processes one message and returns { steps, c, actions }. */
    ingest(ev) {
      const S = this.state, now = ev.t, r = parse(ev.text), h = ev.hint || {};
      const steps = [], actions = [];

      steps.push({ title: 'Observe', text: `Channel: ${ev.ch} · author: ${ev.who} · ${fmt(now)}`,
        why: 'Listens to approved work channels only; never reads personal devices.' });

      const room = h.room || r.room, dept = h.dept || r.dept;
      const dl = h.deadline != null ? h.deadline : r.deadline;
      const fl = Object.assign({}, r.flags, h.flags || {});
      const chips = [];
      if (room) chips.push({ label: `room ${room}` });
      chips.push({ label: DEPARTMENTS[dept] });
      if (dl != null) chips.push({ label: `deadline ${fmt(dl)}${dl >= 1440 ? ' (tomorrow)' : ''}`, tone: 'amber' });
      if (fl.allergy) chips.push({ label: 'allergy', tone: 'red' });
      if (fl.commitment) chips.push({ label: 'promise', tone: 'gold' });
      if (fl.vip) chips.push({ label: 'VIP', tone: 'gold' });
      if (fl.occasion) chips.push({ label: 'occasion', tone: 'gold' });
      if (fl.repeat) chips.push({ label: 'repeat', tone: 'red' });
      if (fl.complaint) chips.push({ label: 'complaint', tone: 'amber' });
      if (fl.done || h.resolveFlag) chips.push({ label: 'done / status', tone: 'green' });
      if (fl.positive || h.positive) chips.push({ label: 'positive', tone: 'green' });
      const cyrillic = /[а-я]/i.test(ev.text);
      steps.push({ title: 'Extract', chips,
        why: (ev.note || 'Entity extraction: room, department, deadline, type, promise and risk signals.') + (cyrillic ? ' Bulgarian input normalised to the shared English record.' : '') });

      let c = null, linked = false;
      if (h.link || (!ev.hint && room)) c = this._findCase(h.link || room);
      if (c) linked = true;

      // Messages that only carry information or a status.
      if (!c && r.type === 'info' && !h.type && !fl.done) {
        steps.push({ title: 'Link', text: 'Informational message without an open case – stored in the room history.',
          why: 'Not every message is a task; the agent does not create noise.' });
        return { steps, c: null, actions };
      }
      if (!c && fl.done && !h.type) {
        steps.push({ title: 'Link', text: `No open case for ${room ? 'room ' + room : 'this message'}. Status recorded; conflict check: none.`,
          why: 'Conflict Detector compares the status with open work orders and promises.' });
        return { steps, c: null, actions };
      }
      if (!c && h.link && (h.resolveFlag || h.ready || h.commitDone)) {
        steps.push({ title: 'Link', text: 'The case is already closed (possibly by you in the demo) – status recorded in the timeline.',
          why: 'No duplicates and no unnecessary notifications.' });
        return { steps, c: null, actions };
      }
      if (!c && h.positive) {
        steps.push({ title: 'Link', text: 'The case is already closed – positive feedback stored in the guest history.', why: 'Guest Loop Closer' });
        return { steps, c: null, actions };
      }
      if (!c) c = this._newCase(ev, r, now);
      c.sources.push({ ch: ev.ch, who: ev.who, t: now, text: ev.text });
      steps.push({ title: 'Link',
        text: linked ? `Added to existing case ${c.id} (${c.title}). Sources: ${c.sources.length}.` : `New case created: ${c.id} – ${c.title}`,
        why: linked ? 'Case Builder: one event per guest/room = one live record, no duplicates.' : 'One live record with source and timestamp on every field.' });

      if (linked) this._updateLinked(c, ev, r, h, fl, now);
      else if (fl.commitment && !c.relOwner) c.relOwner = ev.who;

      if (h.conflict) {
        c.conflict = h.conflict; c.conflictResolved = false; S.conflicts++;
        actions.push(`⚠ Conflict Detector: ${h.conflict}`);
      }
      if (h.resolveFlag || (linked && fl.done && !ev.hint)) this._resolve(c, now, actions);
      if (h.ready) {
        c.waiting = true; c.conflictResolved = true; c.forceP = null;
        c.notes.push(`Room inspected and ready (${fmt(now)}); waiting for arrival.`);
        actions.push('Status confirmed by two sources (work order closed + inspection) → risk lowered.');
      }
      if (h.commitDone) {
        c.commits.forEach(k => { if (!k.done) { k.done = true; if (!k.late) S.promises.ok++; } });
        c.notes.push(`Promise fulfilled (${fmt(now)}).`);
        actions.push('🤝 Commitment Tracker: the promise was kept on time by the receiving shift (warm handover worked).');
        c.warm = false;
      }
      if (h.positive || (linked && r.flags.positive)) {
        this._close(c, now);
        actions.push('Loop closed with positive feedback.');
        if (c.flags.occasion) this.addSuggestion(ANNIVERSARY_SUGGESTION(c.id, c.room));
      }
      if (h.pattern && S.history[c.room]) {
        const n = S.history[c.room].length + 1;
        c.notes.push(`Pattern: signal #${n} for the A/C in ${c.room} within 14 days.`);
        actions.push(`📈 Pattern Engine: signal #${n} for ${c.room} within 14 days → preventive compressor replacement suggested.`);
      }
      if (ev.memory) {
        S.memory.push({ ...ev.memory, t: now, status: 'pending' });
        actions.push(`🧠 Guest Memory: "${ev.memory.item}" – proposed for the profile (requires consent).`);
      }

      const sc = score(c, now);
      c.priority = sc.priority; c.score = sc.score;
      steps.push({ title: 'Prioritise', priority: sc.priority, text: `score ${sc.score} · ${sc.parts.join(' · ')}`,
        why: 'Transparent formula, configurable by the GM – not a black box.' });

      const routed = route(c, now);
      c.shift = routed.shift; c.owner = routed.owner; if (routed.warm) c.warm = true;
      steps.push({ title: 'Route', text: `Owner: ${c.owner} · shift: ${c.shift.name}${c.deadline != null ? ' · deadline ' + fmt(c.deadline) : ''}`,
        rules: routed.rules, why: 'Follow-up Router' });

      if (c.status !== 'done') {
        actions.push(`Notification to ${c.owner}${c.priority === 'P1' ? ' + ' + ROSTER[shiftOf(now).key].DM : ''} (${c.priority}).`);
        if (c.commits.length && fl.commitment) actions.push(`⏰ Commitment Tracker: reminder at ${fmt((c.deadline || now) - 30)}, escalation if not fulfilled by ${fmt(c.deadline)}.`);
        if (c.warm) actions.push('🤝 Flagged for warm handover at the end of the shift.');
      }
      if (h.copilot) { this._copilot(h.copilot, c); actions.push('💡 Manager Copilot: decision options prepared (see below).'); }
      if (!ev.hint && (c.priority === 'P1' || c.priority === 'P2') && c.status !== 'done') this._genericCopilot(c);
      steps.push({ title: 'Act', items: actions.length ? actions : ['Record only.'],
        why: 'Acts within autonomy level 2 (reminders, drafts). Decisions affecting the guest or money stay with a human.' });
      return { steps, c, actions };
    }

    /* ------------------------------------------------------------------ */
    /* human decisions                                                    */
    /* ------------------------------------------------------------------ */

    chooseOption(suggestionId, index) {
      const s = this.state.suggestions.find(x => x.id === suggestionId);
      if (!s || s.chosen != null) return;
      s.chosen = index;
      const o = s.options[index];
      const c = this.state.cases.find(x => x.id === s.caseId);
      if (c) {
        c.notes.push('✔ Approved by the manager: ' + o.t);
        if (!c.ownerAt) { c.ownerAt = this.state.now; this.state.ownTimes.push(this.state.now - c.created); }
        if (o.resolve) this._close(c, this.state.now);
      }
      this._log(`Manager approved "${o.t}" → ${o.ok}`, 'g');
      this.emit('toast', '✔ ' + o.ok);
      this.emit('changed');
    }

    rejectSuggestion(suggestionId) {
      const s = this.state.suggestions.find(x => x.id === suggestionId);
      if (!s) return;
      s.chosen = -1;
      this._log(`Suggestion "${s.title}" rejected – the agent records the feedback for learning.`, 'a');
      this.emit('changed');
    }

    takeCase(id) {
      const c = this.state.cases.find(x => x.id === id);
      if (!c || c.ownerAt) return;
      c.ownerAt = this.state.now; this.state.ownTimes.push(this.state.now - c.created);
      this._log(`${c.owner} took ${c.id} at ${fmt(this.state.now)}`, 'g');
      this.emit('changed');
    }

    completeCase(id) {
      const c = this.state.cases.find(x => x.id === id);
      if (!c) return;
      if (!c.ownerAt) { c.ownerAt = this.state.now; this.state.ownTimes.push(this.state.now - c.created); }
      this._close(c, this.state.now);
      this._log(`✔ ${c.id} completed at ${fmt(this.state.now)}. The agent checks: has the guest been informed? → reminder to ${c.relOwner || c.owner}.`, 'g');
      this.emit('changed');
    }

    acknowledgeHandover(id) {
      const S = this.state, h = S.handovers.find(x => x.id === id);
      if (!h || h.ack) return;
      h.ack = true; h.ackAt = S.now;
      if (S.now <= h.due) S.acks.ok++;
      this._log(`✔ ${h.to} accepted the handover (${h.list.length} cases) at ${fmt(S.now)}`, 'g');
      this.emit('changed');
    }

    setConsent(index, granted) {
      const m = this.state.memory[index];
      if (!m) return;
      m.status = granted ? 'saved' : 'declined';
      this._log(granted ? `🧠 Profile updated: ${m.item}` : 'Guest declined – the information stays for the current stay only.', granted ? 'g' : 'a');
      this.emit('changed');
    }

    /** Creates role-based handovers for every open case (also used for a manual preview). */
    generateHandover(force) {
      const S = this.state, from = shiftOf(S.now), to = nextShift(from);
      this._shiftChange(from.key, to, force);
    }

    addSuggestion(s) {
      const S = this.state;
      if (S.suggestions.find(x => x.id === s.id)) return;
      s.at = S.now; S.suggestions.unshift(s);
      this.emit('toast', '💡 Manager Copilot: ' + s.title);
    }

    /* ------------------------------------------------------------------ */
    /* internals                                                          */
    /* ------------------------------------------------------------------ */

    _log(text, cls = '') {
      this.state.log.push({ t: this.state.now, text, cls });
      this.emit('log');
    }

    _findCase(x) {
      return x ? this.state.cases.find(c => (c.room === x || c.key === x) && c.status !== 'done') : null;
    }

    _close(c, now) {
      c.status = 'done'; c.closed = now;
      c.commits.forEach(k => { if (!k.done) { k.done = true; if (!k.late) this.state.promises.ok++; } });
    }

    _newCase(ev, r, now) {
      const h = ev.hint || {};
      const c = {
        key: h.key || null, id: 'C-' + (++this.state.seq), room: h.room || r.room || null,
        dept: h.dept || r.dept, type: h.type || r.type, title: h.title || autoTitle(r, ev.text),
        guest: h.guest || (r.room ? 'guest in ' + r.room : '—'),
        deadline: h.deadline != null ? h.deadline : (r.deadline != null ? adjustDeadline(r.deadline, now, r.flags.tomorrow) : null),
        flags: Object.assign({}, r.flags, h.flags || {}), sources: [], status: 'open', created: now, ownerAt: null,
        conflict: null, conflictResolved: false, forceP: h.forceP || null, notes: [], commits: [],
        nightRule: !!h.nightRule, priority: 'P3',
      };
      if (c.flags.commitment) c.commits.push({ text: h.commitText || ('Promise: ' + ev.text.slice(0, 70)), deadline: c.deadline, done: false, by: ev.who });
      this.state.cases.unshift(c);
      return c;
    }

    _updateLinked(c, ev, r, h, fl, now) {
      if (h.deadline != null || (!ev.hint && r.deadline != null)) {
        c.deadline = h.deadline != null ? h.deadline : adjustDeadline(r.deadline, now, r.flags.tomorrow);
      }
      Object.assign(c.flags, h.flags || {});
      if (!ev.hint) {
        ['repeat', 'complaint', 'commitment', 'public'].forEach(k => { if (r.flags[k]) c.flags[k] = true; });
        if (r.flags.complaint && c.type !== 'safety') c.type = 'complaint';
      }
      if (fl.commitment) {
        c.commits.push({ text: h.commitText || ('Promise: ' + ev.text.slice(0, 70)), deadline: c.deadline, done: false, by: ev.who });
        if (!c.relOwner) c.relOwner = ev.who;
      }
      if (h.forceP) c.forceP = h.forceP;
      if (h.nightRule) { c.nightRule = true; c.planned = true; }
      if (h.addFlag) c.notes.push(h.addFlag);
    }

    _resolve(c, now, actions) {
      c.conflictResolved = true; c.forceP = null;
      const technical = c.dept === 'ENG' || c.flags.vip;
      c.notes.push((technical ? 'Technical problem fixed' : 'Resolved and confirmed') + ` (${fmt(now)}).`);
      if (c.flags.vip || c.type === 'vip') {
        c.notes.push('Re-inspection needed before ETA.');
        actions.push(`Draft created: "Re-inspect ${c.room} before ${fmt(c.deadline)}" → ${ROSTER[shiftOf(now).key].HSK}`);
      } else {
        this._close(c, now);
        actions.push(`Case ${c.id} closed. Reminder to ${c.relOwner || 'the responsible employee'}: inform the guest.`);
      }
    }

    _copilot(key, c) {
      const p = PLAYBOOK[key];
      if (p) this.addSuggestion({ id: key, caseId: c.id, title: p.title, ctx: p.ctx, options: p.options });
    }

    _genericCopilot(c) {
      this.addSuggestion({ id: 'g' + c.id, caseId: c.id, title: `${c.id} – ${c.title}`,
        ctx: 'Suggestions generated from rules and the SOP base (simulation).',
        options: [
          { t: 'Take over now and inform the guest', d: `${c.owner} takes over; the agent reminds 30 min before the deadline.`, sop: 'SOP-GEN-01 · €0', ok: 'Taken over; guest informed.' },
          { t: 'Escalate to the Duty Manager', d: 'If compensation above the role limit is needed.', sop: 'Rule 5 – authority limits', ok: 'Escalated to the Duty Manager.' }] });
    }

    _checkTimers() {
      const S = this.state, now = S.now, sh = shiftOf(now);
      if (sh.key !== S.lastShift && (now === 900 || now === 1380)) {
        const from = S.lastShift; S.lastShift = sh.key; this._shiftChange(from, sh);
      }
      if (now === 400) this._radar('Morning');
      if (now === 870) this._radar('Afternoon');
      if (now === 1350) this._radar('Night');

      for (const c of S.cases) {
        if (c.status === 'done') continue;
        for (const k of c.commits) {
          if (k.done || k.deadline == null) continue;
          if (now === k.deadline - 30 && !k.reminded) { k.reminded = true; this._log(`⏰ Reminder: "${k.text}" – due ${fmt(k.deadline)} → ${c.owner}`, 'a'); this.emit('toast', '⏰ Reminder: ' + k.text); }
          if (now === k.deadline && !k.late) {
            k.late = true; S.promises.late++; c.priority = 'P1'; c.notes.push('Promise overdue → escalation');
            this._log(`⚠ OVERDUE: "${k.text}" → escalated to ${ROSTER[shiftOf(now).key].DM}`, 'w');
            this.emit('toast', '⚠ Overdue promise – escalated to the Duty Manager');
          }
        }
        if (c.deadline != null && now === c.deadline && !c.commits.length && !c.deadlineHit && !c.waiting) {
          c.deadlineHit = true; c.priority = 'P1';
          this._log(`⚠ Deadline of ${c.id} (${c.title}) passed – the agent escalates.`, 'w');
        }
      }
      // Staff accept cases on their phones (simulated), faster for higher priority.
      for (const c of S.cases) {
        if (c.status !== 'done' && !c.ownerAt && now - c.created >= ACCEPT_MINUTES[c.priority]) {
          c.ownerAt = now; S.ownTimes.push(now - c.created);
          this._log(`📱 ${c.owner} accepted ${c.id} on the work phone (${now - c.created} min)`, 'g');
        }
      }
      for (const h of S.handovers) {
        if (!h.ack && !h.escalated && now >= h.due) {
          h.escalated = true;
          this._log(`⚠ Handover to ${h.to} not acknowledged by ${fmt(h.due)} → ${h.sup} notified`, 'w');
          this.emit('toast', '⚠ Unacknowledged handover – escalated to the supervisor');
        }
      }
    }

    _radar(name) {
      const open = this.state.cases.filter(c => c.status !== 'done');
      const p1 = open.filter(c => c.priority === 'P1').length;
      const promises = open.reduce((a, c) => a + c.commits.filter(k => !k.done).length, 0);
      const text = name === 'Morning'
        ? 'Shift Risk Radar (morning): 1 promise from the night shift found in the logbook, 1 VIP arrival, 0 open P1. The briefing was sent to all departments, including people who are off today.'
        : `Shift Risk Radar (${name.toLowerCase()} shift): ${open.length} open cases, ${p1} P1, ${promises} unfulfilled promises${open.some(c => c.warm) ? ', warm handover pending' : ''}.`;
      this.emit('feed', { t: this.state.now, ch: 'CareLink · briefing', who: 'Agent', text, agent: true });
      this._log(text, 'a');
    }

    _shiftChange(fromKey, to, preview) {
      const S = this.state, from = SHIFTS.find(s => s.key === fromKey);
      const open = S.cases.filter(c => c.status !== 'done');
      const byDept = {};
      open.forEach(c => {
        const r = route(c, S.now); c.shift = r.shift; c.owner = r.owner; if (r.warm) c.warm = true;
        (byDept[c.dept] = byDept[c.dept] || []).push(c);
      });
      Object.entries(byDept).forEach(([dept, list]) => {
        S.handovers.push({ id: 'H' + S.handovers.length, from: from.name, to: ROSTER[to.key][dept], dept, shift: to.name,
          list: list.map(c => c.id), at: S.now, due: S.now + HANDOVER_ACK_WINDOW, sup: ROSTER[to.key].DM, ack: false });
        S.acks.total++;
      });
      this._log(`🔁 Shift ${from.name} → ${to.name}: ${Object.keys(byDept).length} role-based handovers generated for ${open.length} open cases.`, 'a');
      this.emit('feed', { t: S.now, ch: 'CareLink · handover', who: 'Agent',
        text: `Shift ${from.name} → ${to.name}. ${open.length} open cases handed over by role. Acknowledge by ${fmt(S.now + HANDOVER_ACK_WINDOW)}.`, agent: true });
      this.emit('changed');
      if (!preview) this.emit('pause', 'shift');
    }
  }

  function adjustDeadline(d, now, tomorrow) { return (tomorrow || d < now - 60) ? d + 1440 : d; }

  function autoTitle(r, text) {
    const names = { safety: 'Safety / allergy', complaint: 'Complaint', group: 'Group / event', commitment: 'Promise to guest', request: 'Guest request', info: 'Information / status' };
    const clean = text.replace(/\s+/g, ' ');
    return (names[r.type] || 'Case') + ': ' + clean.slice(0, 48) + (clean.length > 48 ? '…' : '');
  }

  return { CareLinkAgent, START, END };
});
