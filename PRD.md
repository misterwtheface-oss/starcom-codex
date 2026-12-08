# Starcom Codex — PRD

**Goal (user, 2026-12-06):** a full codex for **Starcom: Unknown Space** with as much game information indexed as
possible. Phone first, works offline once loaded, live on GitHub Pages (auto-deployed on push).

## Users and jobs
- A player mid-game: "where do I get item X", "what does tech Y unlock", "what is in this anomaly / what are the
  outcomes of this skill check", "which module is best for Z", "what does this ship carry".
- A completionist: every item, discovery, anomaly, artifact, mission and story arc in one searchable place.
- A ship designer: every module's real numbers and every premade blueprint / NPC ship with its totals.

## Scope (P0 = first release)
| # | Feature | P |
|---|---|---|
| F1 | Sections: Research, Modules, Ships, Items, Missions, Anomalies, Discoveries, Factions, Regions, Artifacts, Crew, Reference | P0 |
| F2 | Global search over names, descriptions, analysis text, dialogue and mission log text, with a section filter | P0 |
| F3 | Detail views cross-linked both ways (item -> sources -> mission / anomaly -> region; tech -> modules; ship -> modules) | P0 |
| F4 | Research tree (parent / child, RP, stat bonuses, unlocks, how a hidden tech is revealed) | P0 |
| F5 | Module stats from the game code (base values) + hex footprint; builder category; buildable flag | P0 |
| F6 | Ship / blueprint view: hex layout drawn from the design + totals (hull, mass, speed, turn, energy, shields, DPS, crew, cost) | P0 |
| F7 | Anomaly and conversation dialogue as a readable tree; skill checks with outcome order and the odds rule | P0 |
| F8 | Mission view: description, log / objective text, rewards, story | P0 |
| F9 | Reference: stats, resources, formulas (percentile rule, efficacy, protection), skills | P0 |
| F10 | Game-native look: the game's panels, fonts, colours, icons (06_ui.md survey) | P0 |
| F11 | Installable + offline (service worker, precache of data + UI; art cached on view) | P0 |
| F12 | Skill-check odds calculator for a chosen skill level | P1 |
| F14 | Trading: pick a race, relationship and crew Xenoculture; the game's sell / buy prices per resource with good / bad deals highlighted, artifacts for sale and (Guild Traders) artifacts they buy | P1 |
| F13 | Other languages (i18n files exist for 14 languages) | P2 |

## Out of scope
- Test / editor stories (10 of 79; not reachable in a normal game). Kept out of the shipped data (build flag).
- A ship builder / planner (separate app if wanted).
- Save-file reading.

## Constraints
Workspace app rules (ctx node `app`): mobile first, no scroll reset, lean selection (drop-downs), sans-serif only,
magnitude bars per field, cache-bust stamps, provenance guards, game UI fidelity, minimal chrome. Data and art only
from `_starcom_extract` (never the extract itself in the repo, G-extract-not-in-app). Not affiliated with the
developer; non-commercial fan reference.
