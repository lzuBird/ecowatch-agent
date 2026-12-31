# Architecture

```mermaid
flowchart LR
    UI[Browser operations console] <-->|Run, resume, review| O[Orchestrator Agent]
    UI --> G[Grounded task scope and plan validator]
    G <-->|Schema-bound plan| M[Optional server-side LLM]
    G --> O
    O <-->|Checkpoint and sequenced messages| S[(Browser localStorage)]
    O --> D[Data Agent]
    D --> F[Fixture source or Open-Meteo archive]
    D --> P[Canonical panel and origin]
    O --> A[Analysis Agent]
    P --> A
    A --> T[Statistics and geodesic graph]
    O --> V[Verification Agent]
    F --> V
    P --> V
    T --> V
    O --> E[Decision Agent]
    V --> E
    T --> E
    E --> H[Human review]
    O --> X[Trace and evidence JSON export]
```

```mermaid
stateDiagram-v2
    [*] --> Planning: Custom task
    [*] --> Data: Fixture or fixed archive
    Planning --> Data: Validated LLM plan or labelled rule fallback
    Data --> Data: Retryable failure and budget available
    Data --> Blocked: Invalid, incomplete or conflicting data
    Data --> Failed: Transient budget exhausted
    Failed --> Data: Human retry
    Data --> Analysis: Canonical panel
    Analysis --> Verification: Multi-agent mode
    Analysis --> Decision: Single-pass reference mode
    Verification --> Analysis: Disagreement and one reanalysis available
    Verification --> Blocked: Disagreement persists
    Verification --> Decision: Checks pass
    Decision --> Review: Report staged
    Review --> Approved: Human approval with note
    Review --> Rejected: Human rejection with note
```

## Boundaries and decisions

| Agent | Owns | Evidence or output |
| --- | --- | --- |
| Data | Selects source, runs acquisition, validates schema and reconciles the complete 3 × 15 panel | Raw response mapped to observations, source URLs, normalized row IDs and duplicate count |
| Analysis | Calculates 14-day median and MAD, a robust anomaly score and great-circle adjacency | Six contextual quantities per site plus row citations, flags and spatial edges |
| Verification | Rebuilds the panel from source observations, checks origins and independently derives flag, score and graph results | Pass or fail, reasons and immutable-by-convention rejected artifacts in the trace |
| Decision | Applies a documented risk policy and produces an evidence-bound recommendation | Risk level, policy version, rationale, provenance, caveats and review-ready draft |
| Orchestrator | Validates plans, dispatches stages, persists attempts and controls recovery | Versioned envelopes, stage checkpoints, routing and tool telemetry |
| Planning role | Reads task intent and proposes a bounded tool sequence using a local or remote LLM, with deterministic fallback | Original task, plan origin, validated plan and provider usage |

The primary flag is daily precipitation at or above the plan threshold, default 45 mm. The robust z-score divides deviation from median by the larger of 1 mm and 1.4826 times median absolute deviation. Adjacent flagged sites are within 8 km when spatial graph analysis is selected. An adjacent flagged pair produces ELEVATED, a flagged site without a pair produces WATCH, and a run with zero flagged sites produces LOW. The verifier reconstructs unrounded statistics, then applies the three-decimal wire standard and an epsilon-scaled floating-point tolerance. Source measurements and flags retain their original precision. Verification establishes internal consistency with the source. Gauge accuracy requires separate validation.

The model selects a typed capability profile and proposes a numeric threshold. A deterministic compiler expands that profile into the allowlisted tool sequence and grounds the threshold in a task-specified value or the 45 mm default. The trace keeps both the proposal and the applied plan. The planner cannot skip verification in multi-agent mode, approve a report, invent locations, or supply a tool endpoint. The natural-language scope parser binds dates and coordinates. One model attempt is consumed before dispatch, which prevents another attempt after a mid-request checkpoint. The server caps output at 256 tokens, permits one concurrent provider call, has a bounded process-wide call budget, and uses a 35-second upstream deadline. The browser has a 45-second deadline and preserves the model outcome or fallback reason in the trace.

## Protocol and recovery

Each event has a schema version, run ID, message ID, sequence, UTC timestamp, sender, recipient, message type and typed-by-convention data payload. Dispatch records artifact references. Tool telemetry records success or error and elapsed time. Evidence JSON retains canonical rows, source references, rejected assessments and verification outcomes.

The browser persists a single active run to localStorage. A reload restarts only an unfinished stage and may repeat its read-only calls. The UI acquires a same-origin Web Lock when available to serialize mutations across tabs. Older browsers should use one tab. Sources are allowlisted by code. External calls have a deadline and abort signal. Multi-agent mode retries an acquisition once and reroutes a failed verification once. A failed run can be retried by a human up to three times. All reports pause for a human disposition. The decision interface issues no external remediation actions.

## Deployment boundaries

A static deployment has per-browser state and no account, server-side audit service or shared persistent queue. The log is inspectable and exportable, with no tamper-evidence claim. A new run replaces the prior active checkpoint. Export prior traces when they need to be retained. Production deployment would require a durable job and event store, authenticated review, regional calibration and independent ground truth.
