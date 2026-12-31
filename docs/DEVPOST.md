# ECOWatch Agent

**Tagline:** Traceable environmental screening with independent verification and human review.

**Live console:** https://lzubird.github.io/ecowatch-agent/  
**Source:** https://github.com/lzuBird/ecowatch-agent  
**Technical walkthrough:** https://lzubird.github.io/ecowatch-agent/docs/demo.mp4

## Inspiration

Environmental analysts need to know whether a sudden signal is a plausible event, a data defect, or a result that requires more evidence. ECOWatch Agent makes that distinction inspectable by retaining observations, failed checks and the reasons for a decision.

## What it does

The prototype accepts natural-language historical precipitation tasks. Users provide one to five coordinates and a date range, and the workflow acquires a complete time series, computes baseline and anomaly statistics, optionally checks spatial proximity, and prepares an evidence-bound report. The console shows the original prompt, applied plan, origin, tool calls, source references and decision evidence. The Open-Meteo adapter retrieves actual historical reanalysis. Synthetic fixtures provide known outcomes and reproducible failure injection.

## How it works

An optional server-side LLM interprets task intent and proposes a schema-constrained sequence. The Orchestrator checks its tool allowlist, fixes scope to explicitly provided coordinates and dates, and dispatches Data, Analysis, Verification and Decision agents through a versioned protocol. Deterministic tools compute the results. The verifier independently reconstructs statistics, checks citations and recalculates the adjacency graph. A discrepancy sends the task back to analysis. Bounded retries handle acquisition failures. Saved checkpoints support reload and resume. Humans record the final disposition. The anonymous static deployment runs the deterministic path. The walkthrough and local setup cover the server-backed hybrid path.

## Technical results

In a controlled benchmark of 15 synthetic scenarios repeated five times per mode, multi-agent runs produced 60 of 75 review-ready reports. The single-pass reference produced 50 of 75. The multi-agent graph recovered 20 of 20 injected recoverable faults. The reference workflow has no equivalent verifier or retry policy, so these results compare engineering configurations. A three-way test replayed the same four natural-language tasks per mode against real Open-Meteo data. The locally hosted Qwen planner produced three accepted model plans in four calls, and the applied plan matched the four expected intents after one labelled fallback and threshold grounding. Both coordinated variants repaired the injected citation defect. The single-pass reference carried that citation forward. These are preliminary task-level observations.

## What we learned

A valid-looking risk label can survive a single calculation even if its source citation cannot be resolved. Treating evidence verification as a gate makes this failure observable and repairable. Data completeness remains a separate requirement. Incomplete or contradictory panels stop without a report.

## Impact and next steps

The prototype can teach evidence-based screening and support the design of triage workflows for environmental teams. Operational use would need calibrated local thresholds, independently labelled events, authorized shared review and durability across sessions. Verification here checks internal consistency and cannot establish field accuracy. The prototype does not initiate external interventions.

## Built with and disclosure

HTML, CSS, JavaScript, browser Web Locks and localStorage, Node.js, Open-Meteo Historical Weather API, OpenAI-compatible structured planning, Chromium and FFmpeg. OpenAI Codex substantially assisted implementation, tests and writing. The separately linked EcoWatch GIS lab predates the new Agent implementation and was previously submitted elsewhere. Its runtime code and assets are excluded from this build. See the repository’s architecture, test and disclosure documents.
