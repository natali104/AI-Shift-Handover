/**
 * shifts.js — shift calendar, staffing roster and the Follow-up Router.
 *
 * Time is represented as minutes since midnight. Values >= 1440 mean "next day".
 * The module is UMD-style so the same file runs in the browser (window.CareLink)
 * and in Node (require), which keeps the engine unit-testable.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CareLink = Object.assign(root.CareLink || {}, factory());
})(typeof self !== 'undefined' ? self : globalThis, function () {
  'use strict';

  const SHIFTS = [
    { key: 'morning',   name: 'Morning',   start: 420,  end: 900 },
    { key: 'afternoon', name: 'Afternoon', start: 900,  end: 1380 },
    { key: 'night',     name: 'Night',     start: 1380, end: 1860 },
  ];

  const DEPARTMENTS = {
    GR: 'Guest Relations', FO: 'Front Office', HSK: 'Housekeeping',
    ENG: 'Engineering', FB: 'F&B / IRD', SEC: 'Security',
  };

  /** Illustrative staffing roster: who is on duty, per shift and department. */
  const ROSTER = {
    morning: {
      GR: 'Maria (GR)', FO: 'Ivaylo (FO)', HSK: 'Desislava (HSK supervisor)', ENG: 'Peter (technician)',
      FB: 'Nikolay (IRD/F&B)', SEC: 'Todor (Security)', DM: 'Elena (Duty Manager)',
    },
    afternoon: {
      GR: 'Kalina (GR)', FO: 'Stoyan (FO)', HSK: 'Radost (HSK supervisor)', ENG: 'George (technician)',
      FB: 'Viktor (F&B supervisor)', SEC: 'Todor (Security)', DM: 'Andrey (Duty Manager)',
    },
    night: {
      GR: 'Ivan (Night FO)', FO: 'Ivan (Night FO)', HSK: 'Ivan (Night FO)', ENG: 'Hristo (only night technician)',
      FB: 'Ivan (Night FO)', SEC: 'Ognyan (Security)', DM: 'Nikoleta (Night Manager)',
    },
  };

  /** Formats minutes-since-midnight as HH:MM (wraps past midnight). */
  function fmt(minutes) {
    const m = ((minutes % 1440) + 1440) % 1440;
    return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(Math.floor(m % 60)).padStart(2, '0');
  }

  function shiftOf(t) {
    const m = ((t % 1440) + 1440) % 1440;
    if (m >= 420 && m < 900) return SHIFTS[0];
    if (m >= 900 && m < 1380) return SHIFTS[1];
    return SHIFTS[2];
  }

  function nextShift(shift) {
    return SHIFTS[(SHIFTS.indexOf(shift) + 1) % SHIFTS.length];
  }

  /**
   * Follow-up Router: decides which shift and which person take the next action.
   * Pure function — returns the decision and the human-readable rules that fired.
   *
   *  1. The deadline decides (shift containing deadline minus a 30-minute buffer).
   *  2. "Hot border": a deadline within 45 minutes after the shift ends is handed
   *     over personally (warm handover) and executed by the next shift.
   *  3. Capacity: at night Engineering has a single technician, so non-urgent work
   *     is planned for the morning shift.
   *  6. One voice to the guest: whoever made the promise stays the relationship owner.
   */
  function route(c, now) {
    const rules = [];
    const cur = shiftOf(now);
    let target = c.deadline != null ? shiftOf(c.deadline - 30) : cur;
    let warm = false;

    if (c.deadline != null && c.deadline > cur.end && c.deadline - cur.end <= 45 && c.deadline > now) {
      rules.push(`Rule 2 – hot border: deadline ${fmt(c.deadline)} is within 45 min after the shift ends (${fmt(cur.end)}). The current shift hands over in person (warm handover); the next shift executes.`);
      target = nextShift(cur);
      warm = true;
    } else if (c.deadline != null) {
      rules.push(`Rule 1 – the deadline decides: ${fmt(c.deadline)} falls in the ${target.name.toLowerCase()} shift.`);
    } else {
      rules.push('No explicit deadline → current shift, by the end of the shift.');
    }
    if (c.nightRule) {
      target = SHIFTS[0];
      rules.push('Rule 3 – capacity: only one technician is on duty at night; the work is planned for the morning shift and the room is flagged so it is not sold to a VIP.');
    }
    const owner = ROSTER[target.key][c.dept] || ROSTER[target.key].FO;
    if (c.relOwner) rules.push(`Rule 6 – one voice to the guest: ${c.relOwner} stays the contact for the guest even if execution moves to another shift.`);
    if (c.priority === 'P1') rules.push(`P1 → ${ROSTER[cur.key].DM} is notified as well.`);
    return { shift: target, owner, warm, rules };
  }

  return { SHIFTS, DEPARTMENTS, ROSTER, fmt, shiftOf, nextShift, route };
});
