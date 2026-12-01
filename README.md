# COG-SLATE // Hive-Net

A standalone Angular 22 campaign terminal with strict TypeScript, reactive forms, Signals and hash routing. Campaign records live in a public GitHub Gist.

## Local Development

Requires Node.js 24.15+ (24.16 tested) and npm.

```sh
npm ci
npm start
```

Open http://localhost:4200/#/vox. `npx ng serve` works too. Routes: `#/vox`, `#/map`, `#/wanted`, `#/gangs`.

```sh
npm run build
npm test
```

The production bundle is generated in `dist/cog-slate/browser`. A relative base is supported with `npm run build -- --base-href ./`.

## GitHub Pages

The [deployment workflow](.github/workflows/deploy.yml) builds and deploys on pushes to `main` and supports manual runs. It builds `cog-slate` in production with `--base-href /NecromundaCampaign/` and uploads `dist/cog-slate/browser`.

In the repository's **Settings > Pages**, select **GitHub Actions** as the build and deployment source. Hash-based routes work beneath the repository path without server-side rewrites. No campaign PAT or AI key is required by the deployment workflow.

## Campaign Access

Gist selection priority: `?gist=` URL parameter, saved browser setting, then `b7645308da8c5fc98bfba9015008df97` (Octarines). Put the query before the hash: `http://localhost:4200/?gist=YOUR_GIST_ID#/map`.

The campaign is stored in `campaign.json`. An empty `{}` or a missing campaign file is treated as an uninitialized archive; only a verified owner can initialize it. The app never writes sample data automatically. If the live Gist cannot be reached, **Preview sample** opens the bundled sample archive in read-only mode. On any campaign, Settings also provides a read-only sample preview for local evaluation.

In **Cogitator access**, enter a GitHub PAT and select **Verify owner & connect**. The app calls GitHub `/user` and checks the login against the Gist owner. The default Gist additionally requires owner `Octarines`. Non-owners cannot unlock mutations. Custom Gists use their actual owner. GitHub enforces ownership and token permissions on PATCH as well.

Use a **classic PAT with the `gist` scope**: GitHub's fine-grained PATs do not currently support Gists. A matching owner token without the required scope may validate identity but GitHub will reject saves. Credentials are stored only in this browser's local storage, never in the Gist. They are accessible to scripts on this origin: use a trusted browser/device. Sessions start locked even when a token has been remembered. **Lock & forget token** removes it.

When unlocked and the Gist contains `{}`, **Seed Sample Campaign Data** populates every view. **Reset / Clear Campaign** requires typing `CLEAR` and replaces `campaign.json` with `{}`. Export a JSON backup first. Import validates all records and references and requires confirmation before replacing the remote campaign.

Writes serialize through a busy guard and update local Signals only after GitHub confirms the PATCH. A remote timestamp check detects most concurrent changes; GitHub Gist PATCH has no atomic compare-and-swap, so coordinate simultaneous Arbitrator edits. Network errors retain editor drafts.

## Narrative Engine

The Dispatch Composer includes offline synthesis and **Copy AI Prompt**, neither requiring an API key. Optional browser-based AI generation supports an OpenAI-compatible HTTPS endpoint, API key and model configured in Settings. Battle notes and that key are sent directly to the configured provider, which must permit browser CORS. Provider billing and browser-key exposure apply. Tokens and AI keys are never exported with campaign data.

## Visuals and Printing

The interface follows the references in the `concept` folder: black CRT surfaces, stencil headings, hazard stripes, thin terminal frames and phosphor graphics. The **Phosphor** toolbar control cycles through amber, green and red and remembers the selection in this browser. The monitor control independently disables scanlines.

The Sector Map renders a connected tactical schematic, colored by each custom gang banner, with a sector dossier and a territory ledger. Node positions are generated locally from the territory list, not saved geographic coordinates; connectors are schematic, not campaign travel rules. Filters retain the plotted positions. Larger campaigns expand the plotting surface with local scrolling, including on mobile.

Wanted posters support printing individually or as a complete board and retain their physical paper treatment. The layout supports desktop and mobile, reduced motion and keyboard focus. Fonts use Google Fonts (Black Ops One and Share Tech Mono) with local fallbacks. Lucide supplies toolbar icons. This is an unofficial fan-made tool with no Games Workshop affiliation. The unused industrial photograph remains available in public assets but is no longer displayed in the header.

The available project reference is [copilot_agent_specification.md](copilot_agent_specification.md); the requested `necromunda_campaign_spec.md` was not present. The user's explicit default-Gist and no-deployment requirements override the older reference.
