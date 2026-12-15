/**
 * roi.js — five-driver ROI model for a pilot hotel (3-year horizon).
 *
 * Drivers: (A) time released, (B) avoided service-recovery cost, (C) avoided
 * out-of-order room nights, (D) faster onboarding, (E) retained loyal guests.
 * All inputs are illustrative assumptions; see docs/FINANCIAL_MODEL.md.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CareLink = Object.assign(root.CareLink || {}, factory());
})(typeof self !== 'undefined' ? self : globalThis, function () {
  'use strict';

  const HOTEL = {
    rooms: 300, occupancy: 0.75, adr: 180,
    users: 50, shiftsPerYear: 230, hourlyCost: 18,
    failureRate: 0.01, failuresFromLostInfo: 0.30, recoveryCost: 75,
    sellThrough: 0.75, loyalGuestValue: 2000, loyalMargin: 0.5,
  };

  const COSTS = {
    pilot: { capex: 40000, opex: 16000, ramp: [0.5, 0.85, 1] },
    wave2: { capex: 15000, opex: 12000, ramp: [0.7, 0.95, 1] },
  };

  const SCENARIOS = {
    conservative: { minutes: 7,  realisation: 0.5, prevented: 0.2,  oooNights: 15, hires: 15, hireHours: 4, loyal: 0 },
    base:         { minutes: 15, realisation: 0.6, prevented: 0.35, oooNights: 25, hires: 20, hireHours: 6, loyal: 0 },
    optimistic:   { minutes: 20, realisation: 0.7, prevented: 0.5,  oooNights: 40, hires: 25, hireHours: 8, loyal: 5 },
  };

  /**
   * @param {object} p scenario parameters (see SCENARIOS)
   * @param {'pilot'|'wave2'} stage cost profile
   */
  function model(p, stage = 'pilot', hotel = HOTEL, discount = 0.08) {
    const nights = hotel.rooms * 365 * hotel.occupancy;
    const drivers = {
      time:       hotel.users * hotel.shiftsPerYear * p.minutes / 60 * hotel.hourlyCost * p.realisation,
      recovery:   nights * hotel.failureRate * hotel.failuresFromLostInfo * hotel.recoveryCost * p.prevented,
      outOfOrder: p.oooNights * hotel.adr * hotel.sellThrough,
      onboarding: p.hires * p.hireHours * 2 * hotel.hourlyCost,
      loyalty:    p.loyal * hotel.loyalGuestValue * hotel.loyalMargin,
    };
    const full = Object.values(drivers).reduce((a, b) => a + b, 0);
    const { capex, opex, ramp } = COSTS[stage];
    const yearly = ramp.map(r => full * r);
    const total = yearly.reduce((a, b) => a + b, 0);
    const tco = capex + ramp.length * opex;
    const net = total - tco;

    let cumulative = -capex, payback = null;
    yearly.forEach((y, i) => {
      const n = y - opex;
      if (payback === null && n > 0 && cumulative + n >= 0) payback = i + (-cumulative) / n;
      cumulative += n;
    });
    const npv = -capex + yearly.reduce((a, y, i) => a + (y - opex) / Math.pow(1 + discount, i + 1), 0);

    return { drivers, full, yearly, total, tco, net, roiPct: net / tco * 100, payback, npv, capex, opex, ramp };
  }

  return { HOTEL, COSTS, SCENARIOS, roiModel: model };
});
