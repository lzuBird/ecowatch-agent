# Development and reuse disclosure

## Build window

The official schedule lists the submission period from December 1, 2026, at 10:30 a.m. IST to December 31, 2026, at 8:45 p.m. IST. The new Agent implementation, fixtures, user interface, documentation and evaluation were developed on December 31, 2026. Build dates describe observed work in this session. The organizer determines eligibility.

- [Official schedule](https://zyrelyx-global-ai-hackathon.devpost.com/details/dates)
- [Original build window and disclosure rule](https://zyrelyx-global-ai-hackathon.devpost.com/rules)

## Prior EcoWatch AI

The prior GIS prototype was developed December 27, 2026, within the published date range, and was previously submitted to AI for Humanity. Its history was verified from a public Git clone on December 31:

| Legacy commit | Commit time (UTC+08:00) | Content |
| --- | --- | --- |
| `b7165e3` | Dec 27 12:21:00 | Repository initialization |
| `f71ab2c` | Dec 27 12:22:13 | Offline application and documents |
| `adea3db` | Dec 27 12:23:00 | Editable spectral simulator, random forest and UI |
| `0982a6c` | Dec 27 12:24:09 | Verification scripts |
| `03e918b` | Dec 27 12:24:58 | Screenshots and cover |

The review covered the legacy single-file build, JS simulator and forest, spatial holdout and change statistics, app and Canvas views, export serialization, tests, screenshots and methodological documents. Its reproducible fixtures, visible error reporting and browser-first architecture informed the design. The Agent runtime ships **zero copied legacy application code, data, screenshots or creative assets**. The console links to the original GIS platform, which remains available at its own address. The two products do not share runtime data or state. This preserves legacy functions and distinguishes previously submitted work from the new entry.

- [Legacy Git history](https://github.com/lzuBird/ecowatch-ai/commits/main/)
- [Prior AI for Humanity project](https://devpost.com/software/ecowatch-ai-sdzx97)

## Third-party components and generative assistance

The project uses browser and Node.js standard APIs. The optional Open-Meteo adapter makes real HTTP requests for historical precipitation reanalysis, attributed to [Open-Meteo, CC BY 4.0](https://open-meteo.com/en/license). Browser verification uses Chrome DevTools Protocol. Markdown architecture documents use Mermaid syntax. These are interfaces and authoring formats. No third-party package or external application source is bundled.

The final model evaluation and browser recording used [Qwen2.5-0.5B-Instruct GGUF](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF) (Q4_K_M) and [llama.cpp b13852](https://github.com/ggml-org/llama.cpp/releases/tag/b13852) via a local OpenAI-compatible server. The weight file was resolved at revision `12145bd1d629190a4d44254073650877954d02c9`; the downloaded SHA-256 was `74a4da8c9fdbcd15bd1f6d01d621410d31c6fc00986f5eb687824e7b93d7a9db`. The model and server binaries are external dependencies. They are not bundled with project source. FFmpeg encoded the captured Chromium frames and burned in the original English subtitles. The video uses real application executions and no soundtrack.

The participant supplied the project concept, requirements, target competition, prior project context and decimal regression report. OpenAI Codex provided substantial assistance by designing, writing and verifying the implementation and final upgrade, running experiments, recording the browser demonstration and drafting the materials. The December 31 upgrade retains the same-day Agent codebase and adds the precision contract, dynamic data, planning gateway and comparative evaluation. The optional language model proposes a plan and the app runs its own deterministic verification and risk logic. No fieldwork, sensor installation or independent manual implementation is claimed.
