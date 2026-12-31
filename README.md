# ECOWatch Agent

**Autonomous Multi-Agent Environmental Intelligence System**

Run a precipitation screening task, challenge the computed evidence and route the result to a human reviewer. The hybrid mode uses an optional server-side language model to plan a natural-language task and deterministic agents to acquire data, compute results, verify claims and manage human review. [Public console](https://lzubird.github.io/ecowatch-agent/)

## Run locally

Use Node.js 24 or a comparable modern runtime and a current Chrome or Edge.

```sh
node serve.cjs
```

Open http://127.0.0.1:8787. Choose **Analysis result integrity fault** and **Run and pause before verification**, reload, select **Resume checkpoint**, and watch the independent verifier reject the first analysis and dispatch a corrected run. Open the evidence panel and the rejected trace. Enter a short reviewer note to approve or reject. Export JSON to inspect the actual event and evidence data.

Choose **Custom task** and specify one to five latitude/longitude pairs and two ISO dates covering 5–31 historical days. For example, “Compare nearby rainfall exceedances at 30.32,120.08 and 30.28,120.13 from 2026-07-01 to 2026-07-15.” The task runs against the Open-Meteo historical archive. Choose **Hangzhou precipitation** for the fixed reference window, or an explicitly labelled synthetic scenario to run without internet. Screening levels illustrate an evaluation policy. Operational decisions require independently validated observations and authorized review.

## Enable real LLM planning

The public GitHub Pages demo runs deterministic planning because Pages serves static assets. The same source can run the LLM path through the included Node server. Configure an OpenAI-compatible provider with structured JSON output and select **LLM-assisted multi-agent** for a custom task.

| Server environment | Meaning |
| --- | --- |
| `ECOWATCH_LLM_BASE` | API base, for example `http://127.0.0.1:8093/v1` for a local llama.cpp server |
| `ECOWATCH_LLM_MODEL` | Provider model ID or local server alias |
| `ECOWATCH_LLM_KEY` / `OPENAI_API_KEY` | Optional provider credential, read only by the Node server. With an OpenAI key, the base defaults to OpenAI |
| `ECOWATCH_LLM_BUDGET` | Maximum provider calls for the lifetime of one server process, default 12, hard cap 100 |
| `ECOWATCH_LLM_INPUT_USD_PER_M` / `ECOWATCH_LLM_OUTPUT_USD_PER_M` | Optional tariffs for estimates from actual provider usage. Unspecified estimates are displayed as unavailable |

Example local server command after obtaining llama.cpp and the Qwen GGUF linked in the disclosure:

```text
llama-server -m qwen2.5-0.5b-instruct-q4_k_m.gguf --alias ecowatch-qwen -c 2048 -np 1 -t 6 --host 127.0.0.1 --port 8093
```

In another PowerShell window, start the application from the project directory:

```powershell
$env:ECOWATCH_LLM_BASE='http://127.0.0.1:8093/v1'
$env:ECOWATCH_LLM_MODEL='ecowatch-qwen'
node serve.cjs
```

The browser submits the task to its own Node origin. The provider receives the task and a minimal scope summary. A bounded model call selects statistical screening or adds spatial adjacency. The model proposes a threshold, which the executor grounds in the explicit task threshold or the 45 mm default. Coordinate values cannot become thresholds. Coordinates and dates come from explicit task input. The executor accepts only a validated, compiled tool sequence. Missing model configuration, invalid model output, timeouts and budget exhaustion lead to a labelled rule fallback.

The [existing EcoWatch GIS lab](https://lzubird.github.io/ecowatch-ai/) remains accessible from the console, with its original imagery, classification and change features. The Agent codebase runs independently.

## Verify and deploy

```sh
node tests/benchmark.mjs
node tests/precision.mjs
node tests/planning.mjs
node tests/browser.cjs
node tests/live.mjs
node tests/hybrid.mjs
```

For the Chromium test set `CHROMIUM` to the browser executable if it is outside the default Windows Chrome path. The benchmark rewrites `docs/benchmark-results.json` with real results. The live check requires public internet connectivity and records failures as failures.

- [System architecture and workflow](docs/ARCHITECTURE.md)
- [Test results and metric definitions](docs/TEST_REPORT.md)
- [Development and third-party disclosure](docs/DISCLOSURE.md)
- [Deployment and checklist](docs/DEPLOYMENT.md)
- [Devpost story](docs/DEVPOST.md)
- [Three-minute walkthrough script](docs/DEMO_SCRIPT.md)
- [Captioned recording](https://lzubird.github.io/ecowatch-agent/docs/demo.mp4)
