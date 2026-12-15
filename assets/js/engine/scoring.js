/**
 * scoring.js — transparent priority model.
 *
 *   score = impact (1–5) × urgency (1–5) + modifiers
 *   modifiers: VIP/loyalty +3, special occasion +2, repeat problem +4,
 *              public-review risk +3, open status conflict +4
 *   P1 >= 20, P2 >= 12, otherwise P3; pure information is P4.
 *   Safety and allergy are always P1.
 *
 * The formula is deliberately simple and explainable: a duty manager can read
 * the `parts` array and see exactly why a case got its priority.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./shifts'));
  else root.CareLink = Object.assign(root.CareLink || {}, factory(root.CareLink));
})(typeof self !== 'undefined' ? self : globalThis, function (shifts) {
  'use strict';
  const { shiftOf } = shifts;

  const IMPACT = { safety: 5, vip: 4, conflict: 4, complaint: 3, group: 3, commitment: 3, request: 2, info: 1 };

  function urgency(c, now) {
    if (c.deadline == null) return c.type === 'complaint' ? 3 : 2;
    const d = c.deadline - now;
    if (d <= 30) return 5;
    if (d <= 60) return 4;
    if (d <= 120) return 3;
    return shiftOf(c.deadline) === shiftOf(now) ? 2 : 1;
  }

  function score(c, now) {
    const parts = [];
    let impact = IMPACT[c.type] || 2;
    if (c.conflict && !c.conflictResolved) impact = Math.max(impact, 4);
    const u = urgency(c, now);
    let s = impact * u;
    parts.push(`impact ${impact} × urgency ${u} = ${impact * u}`);

    const f = c.flags || {};
    if (f.vip)        { s += 3; parts.push('VIP / loyalty member +3'); }
    if (f.occasion)   { s += 2; parts.push('special occasion +2'); }
    if (f.repeat)     { s += 4; parts.push('repeat problem (double deviation) +4'); }
    if (f.public)     { s += 3; parts.push('public-review risk +3'); }
    if (c.conflict && !c.conflictResolved) { s += 4; parts.push('status conflict +4'); }

    let priority = s >= 20 ? 'P1' : s >= 12 ? 'P2' : 'P3';
    if (c.type === 'info') priority = 'P4';
    if (c.type === 'safety' || f.allergy) { priority = 'P1'; parts.push('safety / allergy → always P1'); }
    if (c.forceP) { priority = c.forceP; parts.push('status conflict on a VIP arriving within 3 h → P1'); }
    if (c.waiting) { priority = 'P3'; parts.push('room ready, waiting for arrival → P3'); }
    if (c.planned && !f.allergy && c.type !== 'safety' && !c.forceP && priority === 'P1') priority = 'P2';
    return { score: s, priority, parts };
  }

  return { IMPACT, urgency, score };
});
