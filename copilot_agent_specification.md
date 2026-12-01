# Project Specification: Necromunda Underhive Campaign Hub ("COG-SLATE // HIVE-NET")

## 1. Role & Objective
Act as a Senior Frontend Architect and UI/UX Designer. Build a Single-Page Application (SPA) in **Angular** designed to track a slow-burn, multi-month **Necromunda Dominion-style tabletop campaign**.

Because games will be played every few months, the primary goal of this application is **narrative continuity, visual hype, and frictionless state management**—without requiring a dedicated backend server or database.

## 2. Visual Aesthetic: Grimdark Retro-Futurism
The UI must look like an Imperial **Cogitator Terminal / Data-Slate** salvaged from the Underhive:
* **Color Palette:**
  * Background: Deep CRT phosphor black (`#0a0c0a`) and dark rusted iron (`#141714`).
  * Primary Phosphor: Amber/brass terminal glow (`#ffb000`) or radar phosphor green (`#33ff66`) with oxidized copper/rust accents (`#b84a27`).
  * Alerts / Blood / Wanted Stamps: Crimson (`#c92a2a`).
* **Typography:** Monospace fonts (`JetBrains Mono`, `Share Tech Mono`, or `Courier Prime`) for stats, terminal logs, and data tables, paired with bold, condensed industrial stencil/serif headers (`Cinzel` or `Oswald`) for Vox-Cast headlines and Wanted posters.
* **UI Motifs:**
  * Subtle CSS CRT scanline overlay (with a toggle button in the top bar to disable it for readability).
  * Angled/chamfered panel borders (`clip-path`), hazard-stripe dividers, and "classified / excommunicate" stencil badges.
  * Responsive layout: Clean multi-column workspace on desktop (for Arbitrator editing) and stacked mobile cards (for players checking posters/territories at the gaming table).

## 3. Tech Stack & GitHub Pages Hosting Architecture
* **Framework:** **Angular** (latest stable, standalone components, TypeScript strict mode, Reactive Forms, and **Angular Signals** for reactive campaign state).
* **Routing:** Use **`withHashLocation()`** (`#/map`, `#/vox`, `#/wanted`, `#/gangs`) so page refreshes and deep links work cleanly on GitHub Pages without `404` errors.
* **Build Configuration:** Configure `angular.json` / build script to support `--base-href ./` and deploy the static bundle (`dist/<app-name>/browser`) to GitHub Pages.
* **Repository & Folder Structure:**
  ```text
  /
  ├── .github/workflows/deploy.yml       # GitHub Actions workflow deploying dist/<app>/browser to GitHub Pages
  ├── public/
  │   └── sample-campaign.json           # Fallback seed data when no Gist ID is configured
  └── src/
      ├── app/
      │   ├── models/campaign.model.ts   # Strict TypeScript interfaces for Gangs, Zones, Vox, Bounties
      │   ├── services/
      │   │   ├── gist-sync.service.ts   # GitHub Gist REST API reader/writer + owner PAT verification
      │   │   ├── campaign.store.ts      # Signal-based central state store + LocalStorage settings
      │   │   └── lore-engine.service.ts # Offline grimdark synthesizer + optional BYOK AI API hook
      │   ├── features/
      │   │   ├── sector-map/            # Dynamic territory grid/radar + Sector Inspector drawer
      │   │   ├── vox-feed/              # "Previously On..." news feed + Vox Composer modal
      │   │   ├── wanted-board/          # Printable Wanted Posters + Bounty Dossier modal
      │   │   └── gang-registry/         # Dynamic Gang leaderboard + Add/Edit/Retire Gang modal
      │   └── shared/
      │       ├── header-bar/            # Campaign title, Gist sync status, Scanline toggle, Share Link, Settings
      │       └── settings-modal/        # Gist ID, GitHub PAT verification, & optional BYOK AI key
      └── styles.scss                    # CRT theme variables, scanlines, chamfered borders, @media print rules
  ```

## 4. Zero-Backend Storage & Security: GitHub Gist Sync
All campaign state lives in a single JSON file (`campaign.json`) inside a **GitHub Gist**.

### Read & Write Architecture:
1. **Public Read Mode (Default for All Visitors):**
   * On startup, check URL query param `?gist=<GIST_ID>` first, falling back to `localStorage.getItem('necro_gist_id')`, and finally loading `public/sample-campaign.json` in Demo Mode if neither is set.
   * Fetch Gist metadata and content from `https://api.github.com/gists/<GIST_ID>` (parsing `files['campaign.json'].content` to bypass raw CDN caching delays).
   * All edit/create/delete buttons remain **hidden or locked** in Read-Only Observer mode.
2. **Authenticated Write Mode (Owner Verification):**
   * In the **Settings / Cogitator Access** modal, the user enters:
     * `Gist ID`
     * `GitHub Personal Access Token (PAT)` (fine-grained token scoped strictly to Gist Read/Write).
     * `Optional AI API Key` (e.g., Google Gemini or OpenAI-compatible key for narrative generation—stored only in `localStorage`).
   * **Owner Verification Check:** When a PAT is entered, the app calls `GET https://api.github.com/user` and compares `user.login` against the Gist's `owner.login`.
     * If they match: Unlock Write Mode (`COGITATOR UNLOCKED // ARBITRATOR ACCESS`) and store the PAT only in browser `localStorage`.
     * If they do not match (e.g., a stranger enters their own PAT): Display `ACCESS DENIED: TOKEN DOES NOT OWN TARGET GIST` and keep all edit controls locked.
   * **Saving Data:** Every mutation in Write Mode sends a `PATCH` request to `https://api.github.com/gists/<GIST_ID>` updating `campaign.json`, accompanied by a toast indicator (`SYNCING TO COGITATOR...` / `DATA COMMITTED`).
   * Include **`[ EXPORT JSON BACKUP ]`** and **`[ IMPORT JSON ]`** buttons in Settings as an offline safety net.

## 5. Flexible Data Schema (`campaign.json`)
The schema must support **any number of players/gangs** (`0` to `N`) and **any number of custom territory types** added dynamically once the campaign starts. Gangs are identified everywhere primarily by their **custom Gang Name**, with Faction/House and Player Name as secondary metadata.

```json
{
  "meta": {
    "campaignTitle": "THE SUMP-SPIRE RECKONING",
    "cyclePhase": "Cycle 01 // Occupation Phase",
    "lastUpdated": "2026-11-30T10:00:00Z",
    "arbitratorNotes": "House Rule: Weapons may be returned to the Gang Stash between games."
  },
  "gangs": [
    {
      "id": "gang-01",
      "name": "The Ash-Shroud Brethren",
      "faction": "House Cawdor",
      "playerName": "Gunn",
      "colorHex": "#E05A2B",
      "rating": 1000,
      "credits": 25,
      "reputation": 1,
      "motto": "By Flame and Rust We Purge",
      "active": true
    }
  ],
  "territories": [
    {
      "id": "terr-01",
      "name": "Sump-Gate 44",
      "zoneType": "Industrial / Slag",
      "ownerGangId": null,
      "status": "CONTESTED",
      "boonSummary": "+2D6x10 Credits; +1 Ammo Check",
      "description": "A half-submerged loading pier dripping with toxic runoff.",
      "historyLog": ["Cycle 01: Discovered unclaimed in the lower dome."]
    }
  ],
  "wantedBounties": [
    {
      "id": "bounty-01",
      "fighterName": "Brother Malakor",
      "title": "The Torch of Sector 4",
      "gangId": "gang-01",
      "status": "AT LARGE",
      "kills": 3,
      "advancements": 1,
      "baseValue": 125,
      "customBountyOverride": null,
      "crimes": ["Arson", "Guild Tax Evasion"],
      "notableGear": "Chainglaive, Reclaimed Autogun",
      "notes": "Incited a promethium refinery riot and burned three Guild factors.",
      "portraitUrl": ""
    }
  ],
  "voxDispatches": [
    {
      "id": "vox-01",
      "cycleLabel": "CYCLE 01",
      "date": "2026-11-30",
      "headline": "FIRE IN SECTOR 4: ASH-SHROUD ZEALOTS AMBUSH OUTPOST",
      "subhead": "THREE DEAD AS BLUNDERBUSS VOLLEYS LIGHT UP THE LOWER SUMP",
      "body": "Intercepted vox-traffic confirms heavy fighting near Sump-Gate 44...",
      "involvedGangIds": ["gang-01"],
      "mvpFighterName": "Brother Malakor"
    }
  ]
}
```

## 6. Core Views & Interactive Interfaces

### View 1: "Previously On..." Underhive Vox-Cast (`#/vox`)
* **Display:** Styled like an intercepted Imperial broadsheet / vox-transcript (`++ INCOMING VOX-CAST // PRIORITY: OMEGA ++`) in reverse chronological order, showing cycle tag, date, headline, tagged gangs (by custom **Gang Name** and color badge), MVP callout, and full dispatch text.
* **Vox Composer Modal (`[ + TRANSMIT NEW DISPATCH ]` when unlocked):**
  * **Fields:** Cycle/Session Label, Involved Gangs multi-select chips, MVP Fighter Name, and a **Raw Battle Notes (`<textarea>`)** box for rough post-game bullet points.
  * **Two Generation Helpers:**
    1. **`[ SYNTHESIZE / AI GENERATE ]`:** If an optional AI API key is stored in `localStorage`, calls the LLM API with a grimdark Imperial newsroom system prompt to transform the rough bullet points into a dramatic Headline, Subhead, and Body inside editable preview fields. If no AI key is set, uses a built-in **Offline Grimdark Template Synthesizer** to weave the gangs, MVP, and bullets into an Imperial broadcast.
    2. **`[ COPY AI PROMPT ]`:** Copies a formatted prompt (containing the gang names and bullet points) to the clipboard so the user can paste it into an external AI chat and paste the result directly into the editable Headline/Body inputs.
  * **`[ BROADCAST & SAVE TO GIST ]`:** Prepends the new dispatch to `voxDispatches[]` and patches the Gist.

### View 2: Dynamic Sector Map & Territory Tracker (`#/map`)
* **Display:** Renders an arbitrary number of territories (`0` to `N`) as high-contrast tactical Sector Cards in a responsive grid (with dynamic filter pills auto-generated from whatever custom `zoneType` strings exist in `territories[]`, plus a filter by Controlling Gang). Each card shows the zone's name, custom type icon/badge, status stamp (`UNCLAIMED`, `CONTROLLED`, `CONTESTED`, `RUINED`), boon summary, and a glowing border tinted to the owning gang's `colorHex`.
* **Add Territory Modal (`[ + REGISTER NEW SECTOR ]` when unlocked):**
  * Form inputs for **Sector Name**, **Zone Type** (combo-box allowing selection of existing types or typing a brand-new arbitrary type), **Controlling Gang** dropdown (listing gangs by `gang.name`, defaulting to `UNCLAIMED`), **Status**, **Boon Summary**, and **Description**.
* **Sector Inspector Drawer (Clicking any Sector Card):**
  * Shows full lore description, boons, and `historyLog`.
  * When unlocked, provides:
    * **Quick Ownership Reassignment Dropdown:** Changing the owner immediately appends a timestamped transfer entry to `historyLog` and saves to the Gist.
    * **`[ EDIT SECTOR ]`:** Opens the Territory form pre-filled to edit any field.
    * **`[ PURGE SECTOR ]`:** Two-step confirmation button to delete the territory from `territories[]`.

### View 3: Grimdark Wanted Posters (`#/wanted`)
* **Display:** Renders each entry in `wantedBounties[]` as a distressed, perforated **Imperial Bounty Sheet** (`IMPERIAL BOUNTY NOTICE // DEAD OR ALIVE`).
  * Displays fighter name/title, **Gang Name** badge (tinted with `gang.colorHex`), high-contrast monochrome/sepia portrait (or retro CRT silhouette placeholder if `portraitUrl` is empty), confirmed kills, notorious crime tags, notable gear, and calculated reward (`baseValue + (kills * 25) + (advancements * 10)`, or `customBountyOverride`).
  * If `status` is `CAPTURED` or `TERMINATED`, overlays an angled crimson stencil stamp across the poster without deleting it.
  * Includes a **`[ PRINT BOUNTY SHEET ]`** CSS `@media print` mode so players can print physical bounty cards for game night.
* **Bounty Dossier Modal (`[ + ISSUE BOUNTY ]` & `[ UPDATE RECORD ]` on each card when unlocked):**
  * Form inputs for **Fighter Name**, **Epithet/Title**, **Gang Affiliation** dropdown (by `gang.name`), **Status** (`AT LARGE`, `CAPTURED`, `TERMINATED`), **Confirmed Kills**, **Advancements**, **Base Value**, **Custom Bounty Override**, **Crime Tags** (quick-select chips + custom input), **Notable Gear**, **Deeds/Notes**, and **Portrait Image URL**.

### View 4: Dynamic Gang Registry (`#/gangs`)
* **Display:** Scales dynamically to any number of players/gangs. Includes a sortable standings table/cards (sort by **Territories Held**, **Reputation**, or **Gang Rating**), displaying each gang's custom **Gang Name** prominently, alongside Faction/House, Player Name, Motto, Credits, and a list of territories they currently control.
* **Gang Management Modal (`[ + REGISTER NEW GANG ]` & `[ EDIT GANG ]` when unlocked):**
  * Form inputs for **Gang Name** (primary identifier), **House / Faction** (free-text with autocomplete suggestions for standard Necromunda houses), **Player Name**, **Banner Color Picker** (curated high-contrast grimdark/CRT swatches + hex input), **Gang Rating**, **Reputation**, **Credits**, and **Motto**.
  * Includes a **`[ RETIRE / REMOVE GANG ]`** action that prompts confirmation and automatically resets any territories owned by that gang back to `ownerGangId: null` (`UNCLAIMED`).

## 7. Header Controls & Deliverables
1. **Top Command Bar:**
   * Editable Campaign Title & Cycle Phase (when unlocked).
   * Live Gist connection badge (`DEMO MODE`, `READ-ONLY // GIST LINKED`, or `ARBITRATOR // WRITE ACCESS`).
   * **`[ SHARE CAMPAIGN LINK ]`** button: Copies `window.location.origin + window.location.pathname + '?gist=' + gistId` to the clipboard for instant sharing in group chat.
   * **`[ CRT SCANLINES: ON/OFF ]`** toggle and **`[ SETTINGS / COGITATOR ACCESS ]`** modal trigger.
2. **GitHub Actions CI/CD:**
   * Generate `.github/workflows/deploy.yml` configured to build the Angular app (`npm ci && npm run build -- --base-href ./`) and deploy `dist/<app-name>/browser` to **GitHub Pages** on every push to `main`.