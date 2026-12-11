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

In **Cogitator access**, enter a GitHub PAT and select **Verify owners & connect**. The app calls GitHub `/user` and independently checks the login against each Gist owner. Both default Gists additionally require owner `Octarines`. Non-owners cannot unlock mutations. Custom Gists use their actual owner. GitHub enforces ownership and token permissions on PATCH as well.

Use a **classic PAT with the `gist` scope**: GitHub's fine-grained PATs do not currently support Gists. A matching owner token without the required scope may validate identity but GitHub will reject saves. Credentials are stored only in this browser's local storage, never in the Gist. They are accessible to scripts on this origin: use a trusted browser/device. On page reload, a remembered PAT is automatically re-verified against both Gist owners before editing is restored. Rejected tokens or failed verification leave the affected archive read-only. **Lock & forget token** removes it and prevents automatic reconnection.

When unlocked and the Gist contains `{}`, **Seed Sample Campaign Data** populates every view. **Reset / Clear Campaign** requires both owners verified and typing `CLEAR`; it replaces `campaign.json` with `{}` and `campaign-media.json` with `{"portraits":{},"logos":{}}`. Export both JSON backups first. Import validates all campaign records and references and requires confirmation before replacing the remote campaign; it does not replace media.

Writes serialize through a busy guard and update local Signals only after GitHub confirms the PATCH. Before every normal campaign or media save, the client fetches the latest archive without caching and three-way merges it against its loaded version and local changes. Records (including nested gang members) merge by ID; independent field changes, additions and deletions are preserved. Portrait/logo dictionaries merge by entity and field. Competing edits to the same field, edit-versus-delete changes, and competing changes to non-ID lists (such as weapons or crimes) stop the save with a conflict path rather than silently overwrite another player's work. The merged archive is validated before PATCH and adopted locally after success. A changed timestamp alone no longer blocks unrelated saves, and identical timestamps do not bypass the content merge.

Conflicts and network errors leave editor drafts open. Preserve your intended edits, reopen the affected record using a freshly loaded campaign, and reconcile before saving again. Ordinary saves cannot recreate a remotely cleared campaign. Destructive campaign/media clears require the live content to match the loaded archive. Where supported, Web Locks serialize saves across tabs on the same browser origin.

**Concurrency limitation:** GitHub Gist PATCH has no supported atomic compare-and-swap or server-side transaction. Fetch-and-merge handles edits already visible at fetch time, but two different devices can still overwrite each other if both fetch before either PATCH completes. Same-browser locks cannot prevent that cross-device race. Absolute collision prevention requires a transactional backend or server-side save coordinator. Campaign and media Gists also remain separate, non-atomic writes.

## Pixel Portraits and Media

Fighter rosters and wanted posters render original native 64x64 pixel SVG portraits with eight ordered layers: backdrop, outfit, head, scars, eyes, mouth, hair and headgear. Existing portrait settings continue to work with the more detailed artwork. Names deterministically generate fallback portraits when no saved configuration exists, including when the media archive is offline. The editor provides feature steppers, skin/hair/accent swatches, randomization, a 128px preview and opaque 256x256 PNG export with image smoothing disabled.

Gang cards instead display separate 64x64 pixel insignia. The gang editor combines shield/cog/gothic frames, skulls, lightning, wings, blades, circuits and industrial symbols with secondary markings, ornaments, backgrounds and three colors. These original grimdark, cyberpunk and steampunk-inspired parts can be stepped through, randomized and exported as a PNG. Old gang portrait entries are preserved in media but no longer used as gang emblems.

Portrait configurations live only in `campaign-media.json` in a separate Media Gist, default `2fe70a01f277e655ad2f9b1471c91f66` (Octarines). Selection priority is `?mediaGist=`, browser setting `necro_media_gist_id`, then the default. Example: `http://localhost:4200/?gist=CAMPAIGN_ID&mediaGist=MEDIA_ID#/gangs`. Shared links include both IDs. Use distinct Gists so their revisions and writes remain independent.

The media schema is `{ "portraits": { "member-id": PortraitConfig }, "logos": { "gang-id": GangLogoConfig } }`. Missing dictionaries default to empty. Portrait configuration keys are `baseHead`, `skinTone`, `eyes`, `mouth`, `hair`, `hairColor`, `headgear`, `scar`, `outfit`, `accentColor`, and `bgStyle`. Logo keys are `frame`, `symbol`, `secondary`, `ornament`, `bgStyle`, `primaryColor`, `accentColor`, and `backgroundColor`. Feature slots are validated integer indices; colors are six-digit hex strings. No visual configuration or image binary is added to the campaign schema. The old bounty portrait URL remains as a legacy field but pixel portraits are displayed.

A missing media file, `{}`, or a missing `portraits` property is an empty archive; the first owner-authorized save initializes it. Malformed configurations are rejected rather than overwritten. Settings shows separate connection statuses and offers **Export media backup**. The same PAT verifies both owners, with independent write grants. Sessions remain read-only until verification; sample previews cannot save.

Saving a gang writes campaign data and its logo in parallel; saving a member writes that member and portrait in parallel. GitHub cannot commit two Gists atomically: a partial failure identifies which archive succeeded, retains the open draft, and permits retry with the same entity ID to avoid duplicate records. Issuing a warrant writes only its campaign link and reuses the saved member portrait. Reset also reports partial failures rather than claiming success. Deleting a record does not delete its media entry; the full reset clears both media dictionaries.

## Gang Rosters and Warrants

Expand **Fighter roster** on a gang record to view a horizontal table of fighter/vehicle name, type, cost, current/next XP, recovery and lasting injuries. Campaign status, advancements, kills and bounties occupy a separate column. Wide tables scroll locally on smaller screens. Verified owners can add, edit and delete fighters; the fighter editor includes recovery and lasting injuries alongside the existing card fields. Recovery is independent of wanted status, and lasting injuries are independent of card notes. A fighter cannot be deleted while a warrant references them; delete the warrant first. Gang edits preserve the roster.

Fighter value is base cost + weapon and wargear costs + advancement costs. Enter costs manually from the applicable gang list; the app does not supply a rules price list or guess costs for legacy equipment or advances. Structured advancement entries determine the displayed advance count when present; older fighters retain their legacy count. Gang rating is the sum of all fighter values. Wealth is gang rating plus the cost of all stash entries, including Other items; treasury credits are tracked separately and are not added to wealth. Both totals are read-only and calculated from the sheet in the registry, rating sort, and printable roster, regardless of older saved rating/wealth fields. Moving equipment between fighters and stash changes rating but preserves wealth.

The fighter editor offers **New weapon** and **Weapon from stash**, and matching **New wargear** and **Wargear from stash** controls. Each stash picker lists only its equipment type. Weapons and wargear can be returned to the gang stash from their equipment rows. Transfers are staged until **Save fighter**; canceling leaves the saved loadout and stash untouched. Advancements stay with the fighter and cannot be stashed. Other stash items are not equippable. Legacy equipment and advances start with zero itemized costs, preserving the previous fighter value; when itemizing an older inclusive cost, adjust the base cost to avoid counting equipment twice.

Current XP automatically determines a separate **Title** and the lowest XP required for the next row in [the supplied rank reference](reference/model-ranks.webp). Fighter type (such as Champion) is preserved. Titles are Rookie (1-12), Gang Member (13-36), Gang Exemplar (37-84), Gang Hero (85-132), Gang Legend (133-228), and Legend of the Underhive (229+). For example, 4 XP targets 7 and 13 XP targets 19, even though the title does not change at every row. Zero XP is Unranked with a target of 1; at 229+ the next target displays MAX. Targets and titles are derived when viewing older records too; saving a fighter updates its stored target XP (zero denotes no further target at the final rank).

The gang editor shows calculated **Rating** and **Wealth** and records a repeatable **Triumph tracker** with separate triumph and progress values. **Stash** on the gang record is divided into **Wargear**, **Weapons**, and **Other** tables with item names, costs, and edit/remove actions. Weapon entries also retain their profiles. Use the stash add button for new entries; assigning equipment is done only from the fighter editor. Legacy stash notes remain readable and can be explicitly converted, after confirmation, into one zero-cost wargear entry per nonblank line; edit their kinds and prices afterwards as needed. The printable roster shows each stash item's name and cost, and gang edits preserve the inventory. Stash transfers do not spend treasury credits or change advancement entries. Territories continue to use ownership records from the Sector Map. These roster additions are optional in imported campaigns; older records without a roster or priced stash have zero calculated totals, and missing stash/triumphs/injuries and recovery have empty defaults.

**View / print roster** opens the whole gang in a landscape book-style sheet: gang details, territories, triumphs and stash on the left; fighter/vehicle rows on the right. It is available in read-only mode and shares the existing **Phosphor / Reference** preference. Cost uses total fighter value, type uses title, and XP uses the existing card profile, so there are no duplicate values to maintain. Sheets contain 16 rows, with additional sheets for larger gangs and blank rows for smaller ones. The printer button prints only the roster in a light A4 landscape layout, regardless of screen appearance. Long text wraps and can extend the physical print flow; check the browser print preview for unusually lengthy records. Browser-generated headers and footers are controlled in the browser print dialog.

Each fighter has **View card**, available in read-only mode too. Cards follow the supplied model-card reference: name and credits, type, the 13 characteristics, weapon profiles, skills, wargear, current/target XP, then notes. Type uses the fighter title; structured wargear names and legacy notable gear remain readable. Characteristics and weapon values are free text for values such as `3+`, `5"`, or `-`; XP and costs are nonnegative whole numbers. Four weapon rows are displayed by default and more can be added. Status, kills and crimes remain under **Portrait and campaign record**, not on the game card.

The **Phosphor / Reference** control is available in both the card viewer and fighter editor. Phosphor is the default and follows the site's amber, green or red palette; Reference uses distressed paper, a weathered metal frame, a mechanical credit badge and an original faded skull-and-cog archive seal. The decorative artwork stays behind the fields and is hidden in phosphor mode. The choice is remembered in this browser and applies to all displayed cards without changing campaign records. Both modes retain the same information and positioning. Printing always uses the complete reference appearance, including the texture, seal and cog, regardless of the screen preference. Only the cards print: viewer headings, gang names, counts and controls are omitted. Browser-generated page headers and footers, if enabled, are controlled separately in the browser print dialog.

Use the roster checkboxes (or **Select all**) and **View selected cards** to open a game roster showing the selected fighters together. Cards can be edited from that view when unlocked, and saved updates appear there without losing the selection. The printer button prints only the selected cards. Selection is local to the current registry view and does not change the saved gang roster. Existing fighters without a game profile load with blank characteristics and weapons; no rules or default stats are inferred.

On the wanted board, **Issue warrant** selects an existing gang and member, previews their dossier and saves the link. It does not create another fighter. One warrant per member is permitted. Member changes automatically update linked poster details, status, rewards and portrait. Deleting a warrant does not delete the member. Screen posters use the active amber/green/red phosphor palette; printing uses a light, ink-friendly layout.

Legacy campaigns without members load with empty rosters, and existing standalone warrants remain readable with their saved data and portraits. Edit an old warrant and choose a roster member to link it explicitly; no name-based migration or remote write happens automatically. Removing a gang preserves its warrant snapshots and detaches both links. The bundled sample contains linked members for its sample warrants.

## Narrative Engine

Dispatches have two types: **Battle Reports** for battle notes with involved gangs (at least one is required), and **Unverified Hive-Intercepts** for flavour stories, jokes and propaganda, with optional gang mentions. Choose the type in the Dispatch Composer. The Vox Register's type filter defaults to **All dispatches** and combines with archive search. Existing dispatches without a type appear as Battle Reports until edited and saved.

The Dispatch Composer includes offline synthesis and **Copy AI Prompt**, neither requiring an API key. Drafts and prompts follow the selected dispatch type. Optional browser-based AI generation supports **OpenAI / compatible API** and **Google Gemini**, selected in Cogitator Access. Each provider keeps its own API key, endpoint and model in this browser; save settings before switching providers. Existing OpenAI settings remain compatible.

For Gemini, select **Google Gemini**, enter a Gemini API key from Google AI Studio, and select **Save narrative settings**. The defaults are model `gemini-2.5-flash` and API base URL `https://generativelanguage.googleapis.com/v1beta`. Enter the model ID without a `models/` prefix; the app builds the native `generateContent` URL and sends the key in the `x-goog-api-key` header, not in the URL. OpenAI defaults remain model `gpt-4o-mini` and endpoint `https://api.openai.com/v1/chat/completions`.

Battle notes and the selected provider's key are sent directly to its configured endpoint, which must permit browser CORS. Provider billing and browser-key exposure apply. Tokens and AI keys are never exported with campaign data. Failed, blocked, incomplete or invalid AI responses retain the composer's notes; generated copy remains a draft until saved.

## Visuals and Printing

The interface follows the references in the `concept` folder: black CRT surfaces, stencil headings, hazard stripes, thin terminal frames and phosphor graphics. The **Phosphor** toolbar control cycles through amber, green and red and remembers the selection in this browser. The monitor control independently disables scanlines.

The Sector Map renders a connected tactical schematic over original vector artwork: factory floors, cooling arrays, storage vats, service corridors, pipe runs and a survey radar. The decorative layer follows the selected phosphor color while opaque, gang-colored marker plates keep actual territories distinguishable from the background.

Zone type remains free text. Registration and editing offer a **Territory icon** picker with 30 distinct Lucide symbols, covering Archaeotech Device, Bone Shrines, Tech Bazaar, Settlement, Needle Ways, Tunnels, Refuse Drift, Mine Workings, Old Ruins, Gambling Den, Workshop, Stinger Mould Sprawl, Promethium Cache, Sludge Sea, Fighting Pit, Synth Still, Slag Furnace, Narco Den, Toll Crossing, Smelting Works, Drinking Hole, Rogue Doc Shop, Collapsed Dome, Generatorium, Corpse Farm and Wastes, plus Vox Relay, Water Purifier, Watch Post and Vault. Icon labels are suggestions, not restrictions on zone type or faction. Each territory saves its own optional `icon` ID, independent of its type; changing the type does not change the selected icon. Saved icons appear on markers, callouts, the map ledger and gang-owned territory rows. Older territories keep their inferred symbols until edited and saved; opening or canceling the editor does not migrate records.

Every custom type receives a distinct `Tnn` code. Text-based type buttons filter the map without assuming all territories of a type use the same icon. Selecting a marker opens a readable terminal dossier near the location, clamped within the map; on small screens it appears below the plotting surface and is brought into view. Escape closes it and restores marker focus. The full record retains ownership history and owner-only editing controls. No game-specific UI artwork has been copied.

Territories have saved grid coordinates: columns **A-C**, rows **01-1000**. Registration proposes a random free coordinate among the slots farthest from existing contacts, filling a three-row area before expanding as needed. The territory editor offers **Map column**, **Map row**, and a shuffle icon to propose another open location. Coordinates must be unique; moving a territory records its new coordinate in history. Deleting a territory leaves the others in place rather than closing the gap. These are schematic grid locations, not geographic coordinates or travel rules; connectors and industrial buildings remain decorative.

Older territories without saved positions retain the previous zigzag layout. Registering, moving, or purging a territory saves those legacy positions as explicit coordinates before making the change, so existing contacts do not shift. No migration write happens just by viewing the map. Filters retain the plotted positions. Larger campaigns expand the plotting surface with local scrolling, including on mobile. The territory ledger remains available beneath the map.

Wanted posters support printing individually or as a complete board and retain their physical paper treatment. The layout supports desktop and mobile, reduced motion and keyboard focus. Fonts use Google Fonts (Black Ops One and Share Tech Mono) with local fallbacks. Lucide supplies toolbar icons. This is an unofficial fan-made tool with no Games Workshop affiliation. The unused industrial photograph remains available in public assets but is no longer displayed in the header.

The available project reference is [copilot_agent_specification.md](copilot_agent_specification.md); the requested `necromunda_campaign_spec.md` was not present. Explicit user requirements override the older reference; GitHub Pages deployment was added on subsequent request.
