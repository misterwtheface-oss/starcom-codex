# Starcom Codex — SPEC

## 1. Architecture
Static SPA (no framework, no npm deps): `index.html`, `styles.css`, `app.js`, `data/data.js` (`window.SC`), `sw.js`,
`manifest.webmanifest`, `precache-list.json`, `assets/`. GitHub Pages from `main` `/`. Hash routes.

## 2. Data build (`tools/build_data.py [--strict] [--force]`)
- In: `../_starcom_extract/data/app/*.json` (built by the extract's `tools/build_app_data.py`; all game logic and
  formulas are computed there, never in the app), UI survey `../_starcom_extract/data/ui/ui_survey.json`, fonts and
  sprites from `../_starcom_extract/assets/`, content art from `../_starcom_extract/data/streaming/`.
- Campaign only: rows with `campaign: false` are dropped (test / editor stories), unless `--include-test`.
- Out: `data/data.js` (one file, budget 3.5 MB raw), `data/provenance.json`, `assets/{img,thumb,icon,ui,fonts,app}`,
  `precache-list.json`, `manifest.webmanifest`; then `../tools/app/stamp_cache.py .`.
- Art: painted art (anomalies, artifacts, portraits, blueprints, items) lossy WebP q82, detail max 960 px
  (portraits 512, items 256) + thumbs 128 px; icons / UI lossless. Lanczos downscale only (G-no-ai-scaler).
- Guards (`--strict` exits 1): unknown cross-reference ids (tech, module, item, mission, anomaly, faction, region,
  discovery), any image path without a shipped file + provenance, data over budget.

## 3. `window.SC` shape
`{meta, techs, modules, designs, items, missions, anomalies, convos, discoveries, factions, regions, artifacts,
crew, ref, stories, weapons, trade, search}`. Each row: `id`, `name`, short field names; images as stamped paths (`img`, `th`).
`search`: `[[kind, id, haystack]]` lowercased name + all text (descriptions, analysis, dialogue, log).

## 4. Screens
- **Top bar:** brand, section `<select>` (A-lean-selection), search field (global).
- **List:** filter row (text filter + one or two `<select>`s: story, category / type, sort). Rows: icon/thumb,
  name, 1-3 key numbers with magnitude bars (one shared helper; scale = max of that field among shown rows).
- **Detail:** overlay layer (`#/<kind>/<id>`); Back closes one layer (layer-aware Back, cache-and-pwa.md). All
  ids render as links `data-open="kind:id"`. Scroll of the list kept (A-no-scroll-reset).
- **Research:** tree list (indented, collapsible branches), detail = RP, bonuses, unlocks, given by, unhidden by.
- **Module detail:** stats table with units, hex footprint SVG (hexes + occluded), cost with resource icons, tech.
- **Ship detail:** hex layout SVG (each placed module's footprint, rotated / mirrored per the design), module
  list, totals table (base values note), faction.
- **Dialogue:** nested tree; NPC text, player choices, skill checks (skill icon, difficulty, outcomes listed best
  first), links ("goes to ..."), rewards inline.
- **Trading (F14):** filters Race (the 12 campaign traders) / Relationship / Crew Xenoculture (remembered in
  localStorage `sc.trade.*`). Game trade-window layout: resource rows "They have ≈" (typical stock) and "Our Sell / Buy
  Price" in the trader's currency (2 decimals under 100, else 1; TradeResourceRow.cs:83-90). Prices come pre-cut from
  the extract (`SC.trade`, tools/build_trade.py); the app only applies the cut constants. Sell coloured
  `--trade-good` when the race likes the resource, `--trade-bad` when it dislikes it (buy the reverse; game
  uiColors tradeSurplus / tradeDeficit); ★ = best place in the game. Artifacts for sale (with the mission that adds
  them) and artifacts they buy (fixed prices).
- **Search results:** grouped by section, snippet around the match.

## 5. Game-native UI
From `_starcom_extract/code/procedural/06_ui.md`: fonts, palette, panel sprites with 9-slice borders
(`border-image`, whole-pixel slices), icon sizes. One font-stack variable. Text placeholders (`[CREW_ENGINEERING]`,
`[FORWARD]`) render as small styled tokens.

## 6. Offline
`sw.js` (cst-companion scheme): network-first HTML, SHELL cache per BUILD, ASSETS cache from
`precache-list.json` (data, UI, fonts, icons, thumbs). Full art cached when viewed (runtime cache).
