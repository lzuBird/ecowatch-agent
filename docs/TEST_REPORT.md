# Observed test report

## Controlled comparison

Executed on December 31, 2026, on Windows with Node.js 24.19.0. The benchmark runs 15 deterministic scenarios, five repetitions per architecture, for 150 executions. The machine-readable results include every task, observed prediction, expected label, timing and event. Re-run with `node tests/benchmark.mjs`. Timings vary by machine.

| Metric | Single-pass agent | Coordinated agents |
| --- | ---: | ---: |
| Report reached human review | 50 / 75 (66.7%) | 60 / 75 (80.0%) |
| Labelled tasks with scorable predictions | 50 / 60 | 60 / 60 |
| Flag accuracy on scorable site decisions | 145 / 150 (96.7%) | 180 / 180 (100%) |
| Correct citations on emitted reports | 2,245 / 2,250 (99.8%) | 2,700 / 2,700 (100%) |
| Successful recovery from recoverable injected faults | 0 / 20 | 20 / 20 |
| Median execution time | 0.14 ms | 0.21 ms |
| P95 execution time | 48.10 ms | 47.26 ms |
| External API requests and metered spend | 0 / USD 0 | 0 / USD 0 |

The baseline uses the same acquisition, normalization, screening and decision code. It calls each tool once, has no independent verification stage and pauses for the same human review. This comparison measures the combined effect of an independent check and a bounded retry or reroute against that single-pass baseline. It does not isolate the effect of agent count or compare against a single agent equipped with equivalent policies.

The 15 scenarios cover a quiet baseline, local extreme, spatial cluster, dispersed extremes, three-site extreme, duplicate observation, shuffled records, transient source error, timeout, corrupted analysis, dangling citation, incomplete panel, conflicting duplicate, unavailable source, and exact-threshold boundary. Tests inject labelled faults by design. The 45 ms measurement timeout exposes a real cancellable stall without making the local benchmark slow.

**Completion** counts reports staged for review. Invalid or unavailable cases are expected to stop, so maximum useful report coverage is 60/75. **Accuracy** is three site flags per returned report with scenario truth; no-report cases are shown separately as coverage. **Evidence correctness** checks record existence, unique citations and same-site attribution, plus latest cited value. **Recovery** requires a review-ready report, all flags correct and all citations valid on the four recoverable failure families. Latency includes tool retries and excludes human reading time or UI animation. No operational forecast accuracy or causal benefit is inferred.

## Persistence and browser checks

- The Node suite serializes a verification checkpoint, restores it, and simulates a stop after stage dispatch. It confirms reacquisition is avoided, faulted analysis survives in evidence, and rerouting produces a second analysis. It checks approval, rejection, re-review protection and the manual retry ceiling.
- Chrome 159.0.8154.113 ran the real UI against the project server. A test paused before verification, reloaded, resumed, observed the independent rejection and reroute, approved with a note, then reloaded again. The approved state and reviewer note persisted. A 390 CSS pixel viewport had no document-wide overflow and the run generated no captured JavaScript exceptions.
- The benchmark initially lacked the expected ELEVATED label for the timeout fixture’s two neighboring sites. The test expectation was corrected to follow the documented policy and the suite was rerun.
- The final precision tests alternate 0.1 and 0.2 mm, include decimal rounding boundaries and near-threshold values, and prove that 0.001-level changes, nonfinite statistics and illegal observations still fail. Independent verification uses the same serialization precision as the analysis and only an epsilon-scale comparison tolerance.
- Planning tests cover invalid coordinates, duplicate locations, invalid and out-of-bounds dates, forbidden tools, invalid proposals, grounding of model thresholds, variable odd and even baseline lengths, citation sequence and the no-second-model-call rule after checkpoint recovery.

## Three-way live-task comparison

Run `node tests/hybrid.mjs` with the model server configured. This final run submitted four identical natural-language tasks per mode, including one explicitly injected dangling citation after real weather acquisition. It did not replace any API responses. Qwen2.5-0.5B-Instruct Q4_K_M ran locally via llama.cpp. [Raw results](hybrid-results.json)

| Metric | Single-pass | Deterministic multi-agent | LLM-assisted multi-agent |
| --- | ---: | ---: | ---: |
| Review-ready reports | 4 / 4 | 4 / 4 | 4 / 4 |
| Accepted native plans before fallback | 4 / 4 | 4 / 4 | 3 / 4 |
| Applied plan matches task intent | 3 / 4 | 3 / 4 | 4 / 4 |
| Correct source citations | 94 / 95 | 95 / 95 | 95 / 95 |
| Injected citation faults corrected | 0 / 1 | 1 / 1 | 1 / 1 |
| Mean wall time | 881 ms | 423 ms | 774 ms |
| Historical API requests | 7 | 7 | 7 |
| Local model calls, including invalid proposals | 0 | 0 | 4 |
| Model tokens in / out | 0 / 0 | 0 / 0 | 911 / 81 |
| Metered API spend | USD 0 | USD 0 | USD 0 |

Native acceptance measures profile and bounded proposal validation. Applied intent matches the expected profile and threshold, including the labelled fallback. A valid syntactic plan can still miss intent. In a preliminary run, the model incorrectly proposed the coordinate 30.32 as a threshold. The final compiler grounds numeric policy in an explicit task threshold or the 45 mm default and retains the rejected numeric suggestion in the proposal. In the final run, one model plan still required rule fallback. The validity and intent totals therefore have different denominators in meaning, though both use the same four tasks.

Wall times include weather network variation and are from one sequential run. They do not establish that a particular mode is faster. The correction improvement comes from verification and retry policies, which a single agent could also implement. The planning comparison is exploratory and uses four authored tasks. We did not estimate real-world anomaly accuracy because the selected reanalysis does not provide independent ground truth. Model time and tokens were provider-observed. Local inference incurred no per-call charge. CPU and energy costs were outside the measurement.

## Live source

An independent network-enabled Node smoke test exercised the real Open-Meteo historical archive. It made three external requests, normalized 45 rows, passed verification and staged a LOW report. The scene uses modelled historical precipitation. Independent anomaly truth, classification accuracy and real-world citation correctness are **not evaluable** from that panel. Source provenance and internal numerical consistency were checked. The free public API had no metered spend in this smoke check. The live data and its availability remain subject to Open-Meteo. See [live-check.json](live-check.json).

Physical phone testing and field-validation studies are outside the verified scope.
