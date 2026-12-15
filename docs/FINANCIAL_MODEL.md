# Financial model

An illustrative five-driver ROI model for a pilot hotel, plus the economics of scaling to a second wave of hotels. **All inputs are assumptions** chosen to demonstrate the method; they are not data from any hotel or hotel group, and not a forecast. The same model runs in `assets/js/engine/roi.js` and is unit-tested against the figures below.

## Why five drivers

Counting only "minutes saved" is the weakest argument for a hotelier: freed minutes rarely reduce payroll. The value of continuous information lies elsewhere — **fewer failed services and compensations, fewer blocked rooms, faster onboarding and retained loyal guests**.

## Hotel profile (assumptions)

| Parameter | Value | Note |
|---|---|---|
| Rooms / occupancy | 300 / 75% | ≈ 82,125 room nights per year |
| ADR | €180 | Room revenue ≈ €14.8 M per year |
| Platform users | 50 | Front Office, Guest Relations, HSK and Engineering supervisors, F&B, Duty Managers |
| Shifts per employee per year | 230 | Five-day week minus leave and sickness |
| Fully loaded hourly cost | €18 | |
| Service failures | 1% of nights, 30% of them caused by lost information | ≈ 246 cases per year |
| Cost per service recovery | €75 | Discount, voucher, upgrade, manager time |
| Adoption ramp | 50% → 85% → 100% | Pilot, years 1–3 (wave 2: 70% → 95% → 100%) |

## Value drivers (full year at 100% adoption)

| Driver | Formula | Conservative | Base | Optimistic |
|---|---|---|---|---|
| A. Time released | users × 230 × minutes/60 × €18 × realisation | €12,075 | €31,050 | €48,300 |
| B. Avoided service recovery | 246 × €75 × share prevented | €3,696 | €6,467 | €9,239 |
| C. Avoided out-of-order nights | nights × ADR × 75% sell-through | €2,025 | €3,375 | €5,400 |
| D. Faster onboarding | hires × hours saved × 2 people × €18 | €2,160 | €4,320 | €7,200 |
| E. Retained loyal guests | guests × €2,000 × 50% margin | – | – | €5,000 |
| **Total** | | **€19,956** | **€45,212** | **€75,139** |

Scenario parameters: minutes saved 7 / 15 / 20; realisation 50 / 60 / 70%; failures prevented 20 / 35 / 50%; out-of-order nights 15 / 25 / 40; hires 15 / 20 / 25; hours saved per hire 4 / 6 / 8; loyal guests retained 0 / 0 / 5.

## Cost (TCO, 3 years)

| | Pilot hotel | Wave-2 hotel |
|---|---|---|
| One-off (CAPEX) | €40,000 | €15,000 |
| Annual run cost (OPEX) | €16,000 | €12,000 |
| **TCO over 3 years** | **€88,000** | **€51,000** |

Pilot CAPEX covers discovery and baseline (€4k), prototype and PMS/task integrations (€16k), chat/voice/OCR/email connectors (€4k), security and privacy (€4k), training and change management (€5k), testing, PM and contingency (€7k). Replacing a PMS/CRM and device hardware are not included.

## Results

| | Conservative | Base | Optimistic |
|---|---|---|---|
| **Pilot hotel** — 3-year benefit | €46,896 | €106,249 | €176,577 |
| Net effect | −€41,104 | €18,249 | €88,577 |
| **ROI (3 years)** | **−46.7%** | **20.7%** | **100.7%** |
| NPV @ 8% | ≈ −€41,600 | ≈ €8,500 | ≈ €68,000 |
| Payback | not within 3 years | ≈ 2.4 years | ≈ 1.4 years |
| **Wave-2 hotel** — 3-year benefit | €52,882 | €119,813 | €199,119 |
| **ROI (3 years)** | **≈ 3.7%** | **≈ 134.9%** | **≈ 290.4%** |

`ROI = (3-year benefit − 3-year TCO) / 3-year TCO × 100`. Payback uses cumulative cash flow: −CAPEX at the start, then yearly benefit minus OPEX.

**Reading the result.** The pilot carries the full cost of building the integrations, so a modest base-case ROI is expected and honest. The purpose of the pilot is to prove that drivers A–E are real. The strategic value appears when the connectors, rules and training are reused — a wave-2 hotel pays back in under a year in the base case.

## Sensitivity

* **Most sensitive assumption:** minutes saved per employee. One minute per day is worth ≈ €3,450 per year in theory (≈ €2,070 at 60% realisation). With the other drivers at base values, the pilot breaks even at **≈ 11 minutes per employee per shift**.
* **Second:** the share of service failures prevented — which depends on the quality of the Follow-up Router and the Commitment Tracker, not only on the AI model.
* **Excluded upside — reputation.** Cornell Center for Hospitality Research (Anderson, 2012) reports that a one-point higher online rating allows roughly 11% higher price without losing occupancy. For this hotel, a 0.5% ADR gain alone would be ≈ €74,000 per year. It is deliberately **not** in the ROI because it is hard to attribute to one system.

## Pilot KPIs and go / no-go

| KPI | Target (hypothesis) | Measured by |
|---|---|---|
| Shift handover time | −40% | Time study before / after in 3 departments |
| Repeat-ask rate (guest repeats a request) | −50% | Sampled conversations and reviews |
| Promises kept on time | ≥ 95% | Commitment Tracker |
| Time to named owner (P1 / P2) | < 5 min / < 15 min | First signal → confirmed owner |
| Handover acknowledged within 15 min | ≥ 90% | Handover records |
| Service-recovery cost per occupied room | −20% | Accounting codes |
| Out-of-order nights from repeat defects | −25% | PMS room-status reasons |
| Priority accuracy | ≥ 85% agreement | AI priority vs. Duty Manager judgement |
| Alert fatigue | < 10% dismissed as unnecessary | Notification feedback |

**Go to wave 2 if** (1) the measured net effect for months 4–6, annualised at full adoption, exceeds ≈ €37,500 (pilot break-even); (2) there are no critical agent errors on P1 cases (safety, allergies); (3) adoption is above 80%; (4) the projected wave-2 ROI is positive even in the conservative scenario.
