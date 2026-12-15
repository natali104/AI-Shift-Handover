# Architecture

The repository contains two things: a **concept** for an AI platform for hospitality operations (CareLink Operations Hub) and a **runnable simulation** of its agent (CareLink). This document describes both, and states clearly where the simulation stands in for production components.

## 1. Target architecture (concept)

```mermaid
flowchart LR
    subgraph Sources
      PMS[PMS / CRM]:::src
      WO[Work-order & task systems]:::src
      CHAT[Official staff chat]:::src
      VOICE[Voice notes / radio]:::src
      OCR[Logbook photos - OCR]:::src
      MAIL[Email - BEO, Events]:::src
      GUEST[Guest app & reviews]:::src
    end
    subgraph Integration
      GW[API gateway & connectors<br/>event / webhook processing<br/>field-level validation]
    end
    subgraph Context
      STORE[(Case store<br/>event log, metadata)]
      IDX[(Retrieval index<br/>SOP library)]
    end
    subgraph Agent["CareLink agent"]
      EXTRACT[LLM + NLP<br/>entity extraction]
      RULES[Rules engine<br/>priority · routing · SLA]
      COPILOT[Manager Copilot]
    end
    subgraph Experience
      UI[Role-based dashboard<br/>handover · alerts]
      HUMAN{{Human approval}}
    end
    GOV[SSO · RBAC/ABAC · encryption · audit · retention · model monitoring]

    PMS & WO & CHAT & VOICE & OCR & MAIL & GUEST --> GW --> STORE
    STORE <--> EXTRACT
    IDX --> COPILOT
    EXTRACT --> RULES --> COPILOT --> UI --> HUMAN
    HUMAN -->|approved actions| WO
    GOV -. governs .- GW & STORE & Agent & UI
    classDef src fill:#eef3f8,stroke:#315b78;
```

**Design principles**

| Principle | Consequence |
|---|---|
| Complement, don't replace | PMS, CRM and task systems stay the systems of record. CareLink is a coordination layer on top. |
| Hybrid intelligence | An LLM understands free text; deterministic rules decide priority, routing, SLA and authority. |
| Zero extra input | The agent goes where the information already flows (chat, radio, logbook) instead of asking staff to type more. |
| Never invent a status | If sources do not confirm that something is done, the record says *unconfirmed*. |
| Human in the loop | Compensation, room moves, profile writes and closing a case need a person with the right authority. |
| Tasks, not people | The system tracks cases and promises, not individual performance. |

## 2. Demo architecture (this repository)

```
index.html ─┬─ assets/js/hub/main.js         Dashboard UI (sample data, ROI calculator)
            └─ iframe → agent.html
                          └─ assets/js/agent/ui.js        DOM layer (render + events)
                                   │ subscribes to
                                   ▼
                          assets/js/engine/agent.js       CareLinkAgent core (no DOM)
                           ├─ nlp.js        entity extraction (EN + BG rules)
                           ├─ scoring.js    transparent priority formula
                           ├─ shifts.js     shift calendar, roster, Follow-up Router
                           ├─ scenario.js   scripted shift + Manager Copilot playbook
                           └─ roi.js        five-driver financial model
```

* **No build step, no dependencies.** Plain HTML, CSS and JavaScript; it runs from `file://`, any static host and GitHub Pages.
* **UMD-style modules.** Each engine file works as a browser global (`window.CareLink`) and as a Node module, so the engine is unit-tested with `node --test` without a bundler.
* **Event-driven core.** `CareLinkAgent` emits `feed`, `think`, `log`, `toast`, `pause` and `changed`; the UI only renders. This is the same shape a production service would have (events in, decisions and notifications out).
* **Deterministic simulation.** `nlp.js` replaces the LLM with keyword rules so the demo is offline, reproducible and testable. In production this module is replaced by an LLM call that returns the same structured fields.

### What is simulated vs. what production needs

| Component | In this demo | In production |
|---|---|---|
| Channel ingestion | Scripted events in `scenario.js` | Connectors / webhooks per system, OCR, speech-to-text |
| Entity extraction | Regex rules, EN + BG | LLM with schema-constrained output + confidence scores |
| Priority & routing | Real logic (`scoring.js`, `shifts.js`) | Same logic, rules configurable per property by the GM |
| Manager Copilot | Static playbook with SOP references | RAG over the approved SOP library, with citations |
| Persistence | In-memory | Case store + immutable audit log |
| Identity & access | None | SSO, RBAC/ABAC, field-level masking for health data |

## 3. Data flow for one message

1. An event is registered in a source system or channel.
2. The integration layer receives only the permitted fields and validates them.
3. The agent links the record to an existing case (or creates one) and checks timestamps and statuses.
4. The extraction step returns facts and marks unknown or contradictory data.
5. The scoring and routing rules decide priority, owner and the shift that follows up.
6. Notifications and drafts are produced; decisions are offered to the manager.
7. A human accepts, edits or rejects; every change is written to the audit log.

## 4. Security and privacy notes

* **Health data** (allergies) is a special category (GDPR Art. 9): stored only with explicit consent, visible only to roles that need it.
* **Official channels only.** The agent reads approved work channels, never personal phones or private chat groups. The hotel provides an official channel that is more convenient than the ad-hoc group.
* **Data minimisation, retention and a DPIA** are prerequisites for any real deployment, as is consultation with employee representatives where required by local law.
