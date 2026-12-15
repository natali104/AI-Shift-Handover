# AI Shift Handover — CareLink, an AI agent concept for hospitality operations

[![CI](https://github.com/natali104/AI-Shift-Handover/actions/workflows/ci.yml/badge.svg)](https://github.com/natali104/AI-Shift-Handover/actions/workflows/ci.yml)
[![Live demo](https://img.shields.io/badge/live%20demo-GitHub%20Pages-b58b4b)](https://natali104.github.io/AI-Shift-Handover/)
![License](https://img.shields.io/badge/license-MIT-blue)
![Dependencies](https://img.shields.io/badge/dependencies-none-39765e)

An AI platform and an AI agent that stop information from getting lost between hotel shifts, departments and channels.
Academic course project for *AI Strategy* — a **concept with fictional data**, not affiliated with or endorsed by any hotel group.

### ▶ [Open the live demo](https://natali104.github.io/AI-Shift-Handover/) · [CareLink agent (full screen)](https://natali104.github.io/AI-Shift-Handover/agent.html)

![CareLink agent reasoning](docs/images/agent-reasoning.png)

## The problem

In a hotel, information does not flow through one system. It flows through **8–10 parallel channels**: verbal hand-offs, radios, chat groups, logbooks, PMS traces, emails, work orders, the guest app. Much of it never reaches the PMS. At every shift change, promises, allergies, occasions and statuses get lost — and the guest has to repeat the request. One small detail missing is enough to break the stay:

* a nut allergy mentioned to a waiter never reaches the room-service kitchen;
* a late check-out promised by the night shift is unknown to Housekeeping;
* a "ready" room in the PMS still has an open work order;
* a repair finished at 02:00 is never communicated to the guest.

## The solution

| | |
|---|---|
| **CareLink Operations Hub** | The platform: an AI coordination layer on top of existing hotel systems (PMS, CRM, task systems). It does not replace them. |
| **CareLink** | The agent: listens to approved channels, merges messages into one live record per case, prioritises, assigns an owner **and the shift that follows up**, and suggests decisions to the manager. |

Guiding principles: **zero extra input** for staff · **never invent a status** · **human approval** for anything that affects the guest or money · **the agent tracks tasks, not people**.

## Demo

| Hub dashboard | ROI calculator |
|---|---|
| ![Hub dashboard](docs/images/hub-dashboard.png) | ![ROI calculator](docs/images/hub-roi.png) |

**Agent demo (`agent.html`)** simulates one hotel shift, 06:25–23:15. Press *Start* and watch:

* messages arriving from PMS, staff chat, radio, logbook OCR, email, voice and the guest app;
* the agent's reasoning for each one: **observe → extract → link → prioritise → route → act**;
* live cases with P1–P4 priority, owner, follow-up shift and deadline timers;
* **Manager Copilot** options with SOP reference and cost cap that the manager approves;
* automatic **handover at 15:00 and 23:00** with an *Accept* button and escalation after 15 minutes;
* guest memory with consent, recurring-defect detection, and an agent log;
* a free-text box: send your own message in **English or Bulgarian** and see how it is structured.

![Shift handover](docs/images/agent-handover.png)

## Which shift follows up?

The Follow-up Router uses transparent, configurable rules instead of a black box — for example the **"hot border"**: a promise due 30 minutes after the shift ends is handed over in person by the current shift and executed by the next one; at night, when Engineering has a single technician, non-urgent work is planned for the morning. See [docs/AGENT_DESIGN.md](docs/AGENT_DESIGN.md).

Priority is a readable formula — `impact × urgency + modifiers` (VIP, occasion, repeat problem, status conflict) — and safety or allergy is always P1.

## Business case (illustrative)

Five value drivers — time released, avoided service recovery, avoided out-of-order nights, faster onboarding, retained loyal guests.

| 3-year ROI | Conservative | Base | Optimistic |
|---|---|---|---|
| Pilot hotel (TCO €88,000) | −46.7% | 20.7% | 100.7% |
| Wave-2 hotel (TCO €51,000) | ≈ 3.7% | ≈ 134.9% | ≈ 290.4% |

The pilot pays for building the integrations; the value appears when they are reused. Full model, assumptions and sensitivity: [docs/FINANCIAL_MODEL.md](docs/FINANCIAL_MODEL.md).

## Run locally

No build step and no dependencies.

```bash
git clone https://github.com/natali104/AI-Shift-Handover.git
cd AI-Shift-Handover
npm run serve        # or: python3 -m http.server 8080  →  http://localhost:8080
```

You can also open `index.html` directly in a browser. Run the unit tests (Node ≥ 18):

```bash
npm test
```

## Repository structure

```
.
├── index.html                 Hub dashboard (cases, handover, extraction, insights, ROI, embedded agent)
├── agent.html                 CareLink live demo
├── assets
│   ├── css/                   theme.css (tokens) · hub.css · agent.css
│   └── js
│       ├── engine/            Framework-free core, unit-tested
│       │   ├── agent.js       CareLinkAgent: pipeline, timers, handovers, human decisions
│       │   ├── nlp.js         Entity extraction (EN + BG rules; stands in for an LLM)
│       │   ├── scoring.js     Transparent priority model
│       │   ├── shifts.js      Shift calendar, roster, Follow-up Router
│       │   ├── scenario.js    Scripted shift and Manager Copilot playbook
│       │   └── roi.js         Five-driver financial model
│       ├── agent/ui.js        DOM layer for the agent demo
│       └── hub/main.js        DOM layer for the dashboard
├── tests/engine.test.js       node:test suite (priority, routing, NLP, ROI, full simulated shift)
├── docs
│   ├── ARCHITECTURE.md        Target architecture and demo architecture
│   ├── AGENT_DESIGN.md        Agent cycle, 12 modules, rules, autonomy levels
│   ├── FINANCIAL_MODEL.md     ROI model, TCO, sensitivity, KPIs
│   ├── images/                Screenshots
│   └── course-submission/     Full course report (Word, Bulgarian)
└── .github/workflows          CI (runs the unit tests)
```

## Design decisions

* **Engine separated from UI.** `CareLinkAgent` has no DOM and communicates through events, so the same core could run as a service and is covered by tests.
* **Rules where precision matters, language models where understanding matters.** Priority, routing, SLA and authority are deterministic and explainable; free-text understanding is the part an LLM would replace.
* **Explainability.** Every decision exposes the rules and score terms that produced it.

## Limitations

* The "AI" in the demo is **rule-based**; it does not call a language model.
* All names, rooms, figures and messages are fictional. There is no connection to the real systems or data of any hotel group.
* Costs, KPIs and benefits are assumptions that need a measured baseline before any real decision.
* A real deployment needs integration work, a security and privacy review (including GDPR Art. 9 for health data) and consultation with employee representatives.

## License

[MIT](LICENSE)
