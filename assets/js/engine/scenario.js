/**
 * scenario.js — scripted demo shift (illustrative data only) and the Manager
 * Copilot playbook. Times are minutes since midnight.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CareLink = Object.assign(root.CareLink || {}, factory());
})(typeof self !== 'undefined' ? self : globalThis, function () {
  'use strict';

  const EVENTS = [
    { t: 390, ch: 'Logbook (OCR photo)', who: 'Night shift FO',
      text: 'Room 604 – Mr. Petrov: late check-out until 14:00 promised (by Ivan, night shift). Room 318 – wake-up call 07:00 – done.',
      note: 'Handwritten note → OCR → 2 records; the second is already done and creates no case.',
      hint: { room: '604', dept: 'FO', type: 'commitment', deadline: 840, title: 'Late check-out 14:00 – promised by night shift', guest: 'Mr. Petrov', flags: { commitment: true } } },
    { t: 425, ch: 'PMS – arrivals', who: 'System event',
      text: 'VIP arrival: Ms. Georgieva (top-tier loyalty member), room 1102, ETA 12:30. Phone reservation note: "celebrating their wedding anniversary".',
      hint: { room: '1102', dept: 'GR', type: 'vip', deadline: 750, title: 'VIP arrival 12:30 – anniversary', guest: 'Ms. Georgieva (top-tier loyalty member)', flags: { vip: true, occasion: true } },
      memory: { guest: 'Ms. Georgieva', room: '1102', item: 'Wedding anniversary (today)', src: 'Phone reservation note' } },
    { t: 468, ch: 'Staff chat – F&B', who: 'Nikolay (waiter)',
      text: 'The guest in 714 told us at dinner last night that he is allergic to nuts. We have a room-service breakfast ordered for 08:15 – granola and almond milk!',
      hint: { room: '714', dept: 'FB', type: 'safety', deadline: 495, title: 'Nut allergy – breakfast in room 08:15', guest: 'guest in 714', conflict: 'The breakfast order contains granola and almond milk.', copilot: '714' },
      memory: { guest: 'guest in 714', room: '714', item: 'Nut allergy (health data – requires consent)', src: 'Verbal to waiter → F&B chat' } },
    { t: 478, ch: 'Staff chat – F&B', who: 'Nikolay (IRD)',
      text: '714: breakfast replaced – nut-free, the guest confirmed by phone. He thanked us for remembering.',
      hint: { room: '714', link: '714', resolveFlag: true } },
    { t: 510, ch: 'Radio (transcript)', who: 'Housekeeper, floor 8',
      text: '812 the air conditioning is noisy again, the guest complained he could not sleep.',
      hint: { room: '812', dept: 'ENG', type: 'complaint', title: 'Noisy A/C – repeat complaint', guest: 'Mr. Andersen', flags: { repeat: true, complaint: true }, copilot: '812', pattern: true } },
    { t: 550, ch: 'Work-order system', who: 'HotSOS-type integration',
      text: 'WO-5531 · Room 1102 · Leaking shower · Status: OPEN · normal priority.',
      hint: { room: '1102', dept: 'ENG', link: '1102', title: 'WO-5531 leaking shower', addFlag: 'Active work order: leaking shower' } },
    { t: 580, ch: 'PMS – room status', who: 'HSK supervisor (tablet)',
      text: 'Room 1102 – status changed to INSPECTED.',
      hint: { room: '1102', dept: 'HSK', link: '1102', conflict: 'PMS says "Inspected" but WO-5531 (leaking shower) is still open. VIP arrives at 12:30.', forceP: 'P1', copilot: '1102' } },
    { t: 620, ch: 'Task system – Housekeeping', who: 'Automatic schedule',
      text: 'Room 604 is scheduled for cleaning at 11:00 (attendant: Silvia).',
      hint: { room: '604', dept: 'HSK', link: '604', conflict: 'Cleaning at 11:00, but the guest was promised a late check-out until 14:00.', copilot: '604' } },
    { t: 665, ch: 'Voice note', who: 'Peter (technician)',
      text: 'The shower in eleven oh two is fixed, we replaced the mixer. Closing the work order.',
      note: 'The issue is resolved. The agent does not close the VIP case: a re-inspection is needed before 12:30.',
      hint: { room: '1102', dept: 'ENG', link: '1102', resolveFlag: true } },
    { t: 705, ch: 'PMS – room status', who: 'Desislava (HSK supervisor)',
      text: '1102 – re-inspection after repair: ready. The anniversary amenity is in the room.',
      hint: { room: '1102', link: '1102', ready: true } },
    { t: 730, ch: 'Guest app', who: 'Guest, room 507',
      text: 'Hi! Could someone bring two extra pillows to room 507? Feather-free please, I am allergic. Thanks!',
      hint: { room: '507', dept: 'HSK', type: 'request', title: '2 feather-free pillows', guest: 'guest in 507', deadline: 760 },
      memory: { guest: 'guest in 507', room: '507', item: 'Prefers feather-free pillows (allergy)', src: 'Guest app (EN)' } },
    { t: 745, ch: 'Staff chat – Housekeeping', who: 'Radka (attendant)',
      text: 'We delivered 2 feather-free pillows to 507.',
      hint: { room: '507', link: '507', resolveFlag: true } },
    { t: 820, ch: 'Staff chat – Guest Relations', who: 'Maria (GR)',
      text: 'Spoke with the guest in 812 – I promised a call by 15:30 with information on when the A/C will be fixed for good.',
      hint: { room: '812', link: '812', deadline: 930, flags: { commitment: true }, commitText: 'Call by 15:30 (promised by Maria, GR)' } },
    { t: 828, ch: 'PMS – departures', who: 'System event',
      text: 'Room 604 – check-out 13:45. Guest comment at the front desk: "thank you for the late check-out".',
      hint: { room: '604', link: '604', resolveFlag: true } },
    { t: 860, ch: 'Email – Events (BEO)', who: 'Sales & Events',
      text: 'BEO change: "Medical Conference" group – +20 vegetarian menus for dinner at 19:30, ballroom "Balkan".',
      hint: { key: 'BEO', dept: 'FB', type: 'group', deadline: 1170, title: 'BEO change: +20 vegetarian menus (19:30)' } },
    { t: 920, ch: 'Staff chat – Guest Relations', who: 'Kalina (GR, afternoon)',
      text: 'Called the guest in 812 – told him we replace the compressor tomorrow, and he accepted room 1004 for tonight.',
      hint: { room: '812', link: '812', commitDone: true } },
    { t: 950, ch: 'Staff chat – F&B', who: 'Viktor (F&B supervisor)',
      text: 'The kitchen confirmed +20 vegetarian menus for 19:30, ballroom "Balkan".',
      hint: { link: 'BEO', resolveFlag: true } },
    { t: 1050, ch: 'Guest app', who: 'Guest, room 1102',
      text: 'We just arrived – the room is beautiful, thank you so much!',
      note: 'Positive feedback. The agent suggests closing the loop with an anniversary gesture.',
      hint: { room: '1102', link: '1102', positive: true } },
    { t: 1125, ch: 'Radio (transcript)', who: 'Todor (Security)',
      text: 'Guest in room 905 in the lobby – the rental car has not arrived, please ask Front Office to help.',
      hint: { room: '905', dept: 'FO', type: 'request', title: 'Rental car has not arrived', deadline: 1150 } },
    { t: 1140, ch: 'Radio (transcript)', who: 'Todor (Security)',
      text: 'The car for 905 has arrived, the guest has left.',
      hint: { room: '905', link: '905', resolveFlag: true } },
    { t: 1290, ch: 'Staff chat – Front Office', who: 'Stoyan (FO)',
      text: 'The guest in 715 complained about noise from the neighbouring room for the second time tonight.',
      hint: { room: '715', dept: 'SEC', type: 'complaint', title: 'Noise from neighbouring room – second time', flags: { repeat: true, complaint: true }, copilot: '715' } },
    { t: 1305, ch: 'Radio (transcript)', who: 'Ognyan (Security)',
      text: 'Spoke to the neighbours in 717, it is quiet now. I called the guest in 715.',
      hint: { room: '715', link: '715', resolveFlag: true } },
    { t: 1355, ch: 'Staff chat – Engineering', who: 'George (technician)',
      text: 'The A/C compressor in 812 must be replaced. Part ordered – tomorrow by 10:00.',
      hint: { room: '812', link: '812', deadline: 2040, flags: { commitment: true, tomorrow: true }, commitText: 'Compressor replacement tomorrow by 10:00', nightRule: true } },
  ];

  /** Manager Copilot playbook: options carry the SOP reference and a cost cap. */
  const PLAYBOOK = {
    '714': { title: 'Nut allergy in 714 – breakfast 08:15',
      ctx: 'The agent found a conflict: the order contains granola and almond milk. Safety comes first.',
      options: [
        { t: 'Stop and replace the order', d: 'The kitchen prepares a safe alternative; IRD confirms with the guest by phone.', sop: 'SOP-FB-03 Allergen protocol · €0', ok: 'Order stopped; kitchen and IRD notified; guest confirmed.', resolve: true },
        { t: 'Profile marker (with consent)', d: 'GR asks the guest whether to save the allergy for future stays.', sop: 'GDPR Art. 9 – explicit consent', ok: 'Consent request sent; on "yes" a profile marker is added.' }] },
    '812': { title: '812 – noisy A/C, 3rd signal in 14 days',
      ctx: 'Repeat problem (double deviation). The guest said he could not sleep. Similar free rooms: 816, 1004 (clean).',
      options: [
        { t: 'A. Move the guest now', d: 'Offer 1004 (higher floor, same type) + an apology note from the Duty Manager.', sop: 'SOP-GR-07 Service recovery · €0 + note', ok: 'Room move to 1004 offered; HSK prepares; GR escorts the guest.' },
        { t: 'B. Technician now + voucher', d: 'Peter checks within 30 min; €30 dinner voucher (within the GR limit).', sop: 'GR limit up to €50 · €30', ok: 'Technician dispatched; €30 voucher added to the folio.' },
        { t: 'C. Preventive: block the room after check-out', d: 'Replace the compressor instead of a 4th restart. Costs 1 room night, prevents new complaints.', sop: 'Engineering PM · 1 night out of order (≈ €135)', ok: 'Out-of-order block planned for 812 after departure; part ordered.' }] },
    '1102': { title: 'VIP in 1102 – "Inspected" but a work order is open',
      ctx: 'The PMS status does not match reality. ETA 12:30, anniversary, top-tier loyalty member.',
      options: [
        { t: 'A. Set status back to "Not ready"', d: 'Until WO-5531 is closed; HSK re-inspects after the repair.', sop: 'SOP-HSK-02 Room readiness · €0', ok: 'Status set back to "Not ready"; re-inspection planned after the repair.' },
        { t: 'B. Prepare backup room 1104', d: 'Same type, free; upgrade amenity for the anniversary.', sop: 'Within FO authority · €0', ok: '1104 blocked as backup; amenity prepared.' }] },
    '604': { title: '604 – cleaning at 11:00 vs. late check-out 14:00',
      ctx: 'The promise was given verbally by the night shift and found in the logbook. The HSK schedule does not know about it.',
      options: [
        { t: 'Move cleaning after 14:00', d: 'Tell Silvia; "Do not disturb" until 14:00 in the task system.', sop: 'SOP-FO-11 Late check-out · €0', ok: 'Cleaning moved to 14:15; attendant notified.', resolve: true },
        { t: 'Confirm with the guest', d: 'FO calls to confirm the departure time.', sop: 'Commitment Tracker', ok: 'Call scheduled.' }] },
    '715': { title: '715 – noise from neighbouring room, second time',
      ctx: 'Night, repeat complaint. Risk of a public review in the morning.',
      options: [
        { t: 'A. Security visits the neighbouring room', d: 'Polite quiet-hours reminder; call-back to the guest within 15 min.', sop: 'SOP-SEC-04 Noise · €0', ok: 'Security dispatched; call-back by 23:45.' },
        { t: 'B. Offer a quiet room', d: 'Free: 1206 (corner room, away from the lift).', sop: 'Night Manager · €0', ok: 'Room move to 1206 offered.' },
        { t: 'C. Morning gesture', d: 'Breakfast in the room with a note from the Night Manager.', sop: 'Night Manager limit · €25', ok: 'Breakfast and note ordered for 08:00.' }] },
  };

  const ANNIVERSARY_SUGGESTION = (caseId, room) => ({
    id: 'anniv', caseId,
    title: `Anniversary in ${room} – "wow" moment`,
    ctx: 'The guest is happy at arrival. This is the moment to turn a good stay into an unforgettable one.',
    options: [
      { t: 'Cake and GM card at 19:00', d: 'F&B prepares, GR delivers in person.', sop: 'SOP-GR-12 Special occasions · €35', ok: 'Ordered: cake + card for 19:00 (F&B, GR).' },
      { t: 'Late check-out by default', d: 'Offer 14:00 at no charge.', sop: 'Within FO authority · €0', ok: 'Profile updated: late check-out 14:00 offered.' }],
  });

  const HISTORY = {
    '812': [{ when: '11 days ago', text: 'Noise from A/C – unit restarted' }, { when: '5 days ago', text: 'A/C not cooling – filter cleaned' }],
    '715': [],
  };

  return { EVENTS, PLAYBOOK, ANNIVERSARY_SUGGESTION, HISTORY };
});
