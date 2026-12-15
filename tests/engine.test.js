'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

const { fmt, shiftOf, route } = require('../assets/js/engine/shifts');
const { parse } = require('../assets/js/engine/nlp');
const { score } = require('../assets/js/engine/scoring');
const { roiModel, SCENARIOS } = require('../assets/js/engine/roi');
const { EVENTS } = require('../assets/js/engine/scenario');
const { CareLinkAgent } = require('../assets/js/engine/agent');

test('shift calendar and time formatting', () => {
  assert.equal(fmt(930), '15:30');
  assert.equal(fmt(1440 + 600), '10:00');
  assert.equal(shiftOf(8 * 60).key, 'morning');
  assert.equal(shiftOf(15 * 60).key, 'afternoon');
  assert.equal(shiftOf(2 * 60).key, 'night');
});

test('NLP extracts room, deadline and flags in English and Bulgarian', () => {
  const en = parse('We promised the guest in room 812 a call by 15:30, the A/C is noisy again');
  assert.equal(en.room, '812');
  assert.equal(en.deadline, 930);
  assert.equal(en.dept, 'ENG');
  assert.ok(en.flags.commitment && en.flags.repeat);

  const bg = parse('Гостът от 714 е алергичен към ядки, закуска в стаята за 08:15');
  assert.equal(bg.room, '714');
  assert.equal(bg.deadline, 495);
  assert.equal(bg.type, 'safety');
  assert.ok(bg.flags.allergy);

  assert.equal(parse('call the guest by 6 pm').deadline, 18 * 60);
});

test('allergy is always P1', () => {
  const c = { type: 'safety', flags: { allergy: true }, deadline: 1200, conflict: null };
  assert.equal(score(c, 480).priority, 'P1');
});

test('priority formula adds modifiers transparently', () => {
  const c = { type: 'complaint', flags: { repeat: true }, deadline: 930, conflict: null };
  const r = score(c, 900);                       // 30 minutes before the deadline
  assert.equal(r.score, 3 * 5 + 4);              // impact 3 × urgency 5 + repeat 4 = 19
  assert.equal(r.priority, 'P2');                // P1 starts at 20
  assert.ok(r.parts.some(p => p.includes('repeat')));

  const vip = score({ ...c, flags: { repeat: true, vip: true } }, 900);
  assert.equal(vip.score, 22);                   // + VIP 3
  assert.equal(vip.priority, 'P1');
});

test('Follow-up Router uses the hot-border rule', () => {
  // Deadline 15:30 is 30 minutes after the morning shift ends at 15:00.
  const c = { deadline: 930, dept: 'GR', priority: 'P2' };
  const r = route(c, 13 * 60 + 40);
  assert.equal(r.shift.key, 'afternoon');
  assert.equal(r.warm, true);
  assert.match(r.owner, /Kalina/);
});

test('Follow-up Router plans non-urgent night engineering work for the morning', () => {
  const r = route({ deadline: 2040, dept: 'ENG', nightRule: true, priority: 'P3' }, 1355);
  assert.equal(r.shift.key, 'morning');
});

test('ROI model reproduces the documented scenarios', () => {
  const base = roiModel(SCENARIOS.base, 'pilot');
  assert.equal(Math.round(base.full), 45212);
  assert.equal(base.tco, 88000);
  assert.equal(base.roiPct.toFixed(1), '20.7');

  assert.equal(roiModel(SCENARIOS.conservative, 'pilot').roiPct.toFixed(1), '-46.7');
  assert.equal(roiModel(SCENARIOS.optimistic, 'pilot').roiPct.toFixed(1), '100.7');
  assert.equal(roiModel(SCENARIOS.base, 'wave2').roiPct.toFixed(1), '134.9');
});

test('full simulated shift: no unhandled P1, promises kept, handovers escalate when ignored', () => {
  const emitted = [];
  const agent = new CareLinkAgent(EVENTS, (type, payload) => emitted.push(type));
  while (!agent.finished) agent.tick();
  const S = agent.state;

  assert.ok(S.cases.length >= 8);
  assert.ok(S.conflicts >= 3, 'status conflicts are detected');
  assert.equal(S.promises.late, 0, 'no promise became overdue in the scripted shift');
  assert.ok(S.handovers.length > 0, 'handovers are generated at 15:00 and 23:00');
  assert.ok(S.log.some(l => l.text.includes('not acknowledged')), 'unacknowledged handovers escalate');
  assert.ok(emitted.includes('pause'), 'the UI is told to pause on P1 / shift change');
});

test('manager approval of a Copilot option closes the case and is logged', () => {
  const agent = new CareLinkAgent(EVENTS, () => {});
  while (agent.state.now < 500) agent.tick();      // allergy event delivered at 07:48
  const s = agent.state.suggestions.find(x => x.id === '714');
  assert.ok(s, 'allergy conflict produced a suggestion');
  agent.chooseOption('714', 0);
  const c = agent.state.cases.find(x => x.id === s.caseId);
  assert.equal(c.status, 'done');
  assert.ok(agent.state.log.some(l => l.text.includes('Manager approved')));
});

test('typed free-text message creates a case without scripted hints', () => {
  const agent = new CareLinkAgent(EVENTS, () => {});
  const res = agent.ingest({ t: 600, ch: 'Staff chat', who: 'demo', text: 'Room 309 guest says the shower is leaking again, very unhappy.' });
  assert.ok(res.c);
  assert.equal(res.c.dept, 'ENG');
  assert.equal(res.c.room, '309');
  assert.ok(['P1', 'P2'].includes(res.c.priority));
});
