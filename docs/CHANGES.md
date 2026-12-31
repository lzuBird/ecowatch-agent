# Final upgrade changes

| Files | Delivered change |
| --- | --- |
| `src/agents.mjs`, `tests/precision.mjs` | Shared three-decimal wire precision with an epsilon-scale discrepancy bound. Independent recomputation now handles variable windows and validates latest-row citation order. |
| `src/plan.mjs`, `src/model-server.mjs`, `serve.cjs` | Grounded natural-language scope, policy and tool allowlists, real local or remote structured model calls, request and token budgets, deadline, telemetry and same-origin gateway. |
| `src/engine.mjs`, `src/sources.mjs` | Checkpointed planning, labelled fallback, validated plans and live multi-site historical acquisition with actual per-site source references. Retained deterministic verification, rerouting and human review. |
| `index.html`, `src/ui.mjs`, `src/style.css` | Custom task entry, planning modes, original task and proposal view, source and status display and trace download. |
| `tests/benchmark.mjs`, `tests/planning.mjs`, `tests/hybrid.mjs`, `tests/live.mjs`, `tests/browser.cjs` | Reproducible regressions, policy checks, three-way live-data evaluation, real model UI verification and recording. |
| `docs/benchmark-results.json`, `docs/hybrid-results.json`, `docs/live-check.json` | Observed benchmark and integration evidence. |
| `README.md`, `docs/ARCHITECTURE.md`, `docs/TEST_REPORT.md`, `docs/DISCLOSURE.md`, `docs/DEPLOYMENT.md`, `docs/DEVPOST.md`, `docs/DEMO_SCRIPT.md` | Final setup instructions, architecture diagrams, interpretation, provenance, deployment and submission copy. |
| `docs/demo.mp4`, `docs/demo.en.srt` | Real application recording with embedded English subtitles and a separate subtitle file. |
| `.gitignore`, `.nojekyll` | Public repository hygiene and static publishing configuration. |

The original GIS system remains available at its original address. The final Agent version runs a public static console and an optional local or separately hosted model gateway. The public Pages site uses a transparent rule fallback. A real browser run of the server-backed mode is in the walkthrough.
