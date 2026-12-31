# Deployment and submission checklist

**Repository:** [lzuBird/ecowatch-agent](https://github.com/lzuBird/ecowatch-agent)  
**Public static console:** [ECOWatch Agent](https://lzubird.github.io/ecowatch-agent/)

## Static deployment

The repository root contains `index.html` and its modules under `src/`. No runtime build or secrets are required. Use a static HTTPS host that serves `.mjs` as JavaScript.

1. Use the standalone Agent repository. Keep the legacy GIS repository and its Pages deployment available.
2. For GitHub Pages, choose the new repository’s **Settings → Pages → Deploy from a branch → main / (root)**. Serve the files directly. For a static host with an output-directory field, use the repository root.
3. Open the HTTPS URL in a signed-out browser. Run the synthetic integrity-fault case, reload after a pause, and record a review. Check trace export. Test the archive source separately from the browser and record its observed status.
4. Link the exact working deployment and accessible source repository in Devpost. If used on a for-profit service, check Open-Meteo’s API service terms independently of its dataset license.

The public Pages console runs all deterministic tools and uses clearly labelled rule fallback for the model option. The full hybrid path is inspectable by running `node serve.cjs` with the provider variables in the README. An administrator can host this server separately with TLS and private provider credentials. The public planner is disabled by default. Enabling it explicitly requires a traffic and budget policy, and the built-in cap resets per process. The static app uses one checkpoint per browser origin and the supplied Node server has no shared login or server-side job storage.

## Zyrelyx submission checklist

- [x] Runnable Agent source, architecture and setup summary.
- [x] Reproducible benchmark, actual result artifact and development disclosure.
- [x] Devpost English story and approximately three-minute technical walkthrough script.
- [x] Publish independent source and deploy its static console.
- [x] Verify the repository and public console without authentication. Exercise recovery and live historical data on the deployed site.
- [x] Prepare the captioned technical walkthrough at [the public MP4 URL](https://lzubird.github.io/ecowatch-agent/docs/demo.mp4).
- [ ] Add an accepted video-platform URL if required by the Devpost video input.
- [ ] Confirm participant eligibility, team information and disclosures. Add the source, live build and video links in Devpost, and submit before the deadline.

The official schedule lists December 31, 2026 at 8:45 p.m. IST, equivalent to **23:15 on December 31 in China Standard Time**. The official requirements include a working deployment and a technical walkthrough video. [Event requirements](https://zyrelyx-global-ai-hackathon.devpost.com/#requirements) · [Official schedule](https://zyrelyx-global-ai-hackathon.devpost.com/details/dates)
