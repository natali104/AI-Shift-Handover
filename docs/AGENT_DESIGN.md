# CareLink — agent design

**Mission:** *no detail about a guest is lost between people, shifts and channels — without asking staff to type more.*

CareLink is an agent, not a chatbot: it is **proactive** (it observes channels and notices problems without being asked), **goal-driven** (every case must reach a closed loop) and **tool-using** (it reads systems and drafts tasks and notifications) within explicit autonomy limits.

## Work cycle

```mermaid
flowchart LR
    A[Observe] --> B[Understand] --> C[Decide] --> D[Act] --> E[Verify] --> F[Learn]
    F -.-> A
    D -->|needs authority| H{{Manager approval}}
    H --> E
```

| Step | What CareLink does | Example |
|---|---|---|
| Observe | Receives an event from an approved channel | Waiter writes in the F&B chat: guest in 714 is allergic to nuts |
| Understand | Extracts room, guest, type, promise, deadline; links to open cases | Room 714 → reservation with a nut-containing breakfast ordered for 08:15 |
| Decide | Scores priority, detects conflicts, selects owner and shift | Safety → P1; owner: IRD supervisor, morning shift |
| Act | Notifies, drafts a task, prepares options for the manager | Notice to kitchen and IRD; option "stop and replace order" for the manager |
| Verify | Waits for confirmation, escalates when it does not come | No confirmation within 10 min → Duty Manager |
| Learn | Records the outcome; updates the profile *with consent* | Allergy appears in the next pre-arrival briefing |

## Modules

| # | Module | Purpose | Autonomy |
|---|---|---|---|
| 1 | Omni-Channel Listener | Reads PMS, work orders, staff chat, voice, logbook OCR, email, guest messaging | read-only |
| 2 | Case Builder | Merges messages from different channels into one case; removes duplicates; keeps the source of every field | autonomous |
| 3 | Guest Memory | Preferences, occasions, allergies, issue history (with consent) | suggests |
| 4 | Priority & Risk Engine | P1–P4 and experience risk | autonomous (classifies) |
| 5 | Commitment Tracker | Detects promises ("we will call you by 15:30"), assigns owner and deadline | autonomous reminders |
| 6 | Conflict Detector | Compares statuses across systems | flags only |
| 7 | Follow-up Router | Decides which role and which shift performs the next action | suggests; supervisor confirms |
| 8 | Manager Copilot | 2–3 decision options with SOP reference and cost cap | suggests only |
| 9 | Handover Composer | Role-based handover with an "Accept" button | draft; human confirms |
| 10 | Shift Risk Radar | Briefing 30 min before each shift: VIPs, risky rooms, open promises | autonomous (informs) |
| 11 | Pattern & Insight Engine | Recurring defects and trends | suggests |
| 12 | Guest Loop Closer | Checks the guest was informed; proposes a "wow" gesture | suggests |

## Priority model (`assets/js/engine/scoring.js`)

```
score = impact (1–5) × urgency (1–5) + modifiers
modifiers: VIP / loyalty +3 · special occasion +2 · repeat problem +4 · public-review risk +3 · open status conflict +4
P1 ≥ 20 · P2 ≥ 12 · P3 otherwise · P4 = information only
Safety and allergy are always P1.
```

Urgency is derived from the time left to the deadline (≤ 30 min → 5, ≤ 60 → 4, ≤ 120 → 3, same shift → 2, later → 1). The scoring function returns the list of terms it used, so a duty manager can see *why* a case is P1.

## Which shift follows up (`assets/js/engine/shifts.js`)

| Rule | Logic | Example |
|---|---|---|
| 1. The deadline decides | The follow-up goes to the shift that contains the deadline (minus a 30-minute buffer) | Call promised by 17:00 → afternoon shift |
| 2. Hot border | A deadline within 45 min after the shift ends: the current shift hands over in person (*warm handover*); the next shift executes | Call by 15:30 when the shift ends at 15:00 |
| 3. Capacity | At night Engineering has one technician; non-urgent work goes to the morning and the room is flagged | Squeaky wardrobe door → morning; room not sold to a VIP |
| 4. Guest presence | Contact is planned when the guest is in the hotel or via the preferred channel | Guest at a conference until 18:00 → message now, call after 18:00 |
| 5. Authority | Compensation above the role limit goes to the Duty Manager | Free night → Duty Manager only |
| 6. One voice | Whoever promised stays the relationship owner | The guest hears the same name again |
| 7. No ack, no handover | No "Accept" within 15 min of the shift start → escalation to the supervisor | Night receptionist has not opened the handover |

Rules 1, 2, 3, 6 and 7 are implemented and unit-tested; rules 4 and 5 are described in the concept and appear in the Copilot playbook.

## Autonomy levels — autonomy is earned

| Level | Behaviour | When |
|---|---|---|
| 0 Observer | Listens and structures; staff do not see the output (compared with the real handover) | Shadow mode |
| 1 Advisor | Shows cases, priorities and suggestions; humans decide everything | Start of the pilot |
| 2 Assistant | Automatic reminders, drafts of handovers and tasks | After ≥ 85% priority accuracy |
| 3 Bounded executor | Creates low-risk tasks by itself (e.g. a work order without a duplicate) and reports | After proven accuracy and GM approval |
| Never | Compensation, reservation changes, payments, medical, legal or disciplinary decisions, evaluating employees | Hard limit |

## Inspiration from industry practice

CareLink digitises and scales practices that strong luxury operators already run with people and discipline: a daily pre-shift line-up (briefing), empowering staff to resolve a guest problem on the spot within a spending limit, guest-preference recognition, and incident ("glitch") logging with closed loops. The examples are illustrative; this project does not claim they are used by any specific company in this form.
