# Starcom Codex — PLAN

## Status
- 2026-12-06: **P0 live** https://misterwtheface-oss.github.io/starcom-codex/ (steps 1-6 done; pwa_check pass, build --strict clean).
- 2026-12-06 session 3: phone tour of every section + detail; fixes (section picker on first load, region headings,
  module key stat, module/ship panels = game module-details skin, panel text colours); Reference gains weapon types;
  ship totals gain fixed-gun DPS + missiles. pwa_check pass.
- Data: 189 techs, 108 modules, 218 ships / blueprints, 146 items, 371 missions (named ones shown), 255 anomalies,
  225 conversations, 206 discoveries, 65 factions, 101 regions, 38 artifacts; data.js 2.6 MB, art 23 MB (art cached on view).

## Steps
1. Data build `tools/build_data.py` (SPEC 2-3) with strict guards — P0
2. App shell, routing, lists, search, detail overlays (SPEC 4) — P0
3. Research tree, module / ship hex SVGs, dialogue tree — P0
4. Game-native styling from 06_ui.md (SPEC 5) — P0
5. PWA: sw.js, manifest, icons, precache; cache-bust hook — P0
6. Phone screenshots (tools/app/shot.py), pwa_check, push, Pages live — P0
7. Skill-check odds calculator — P1 (done)

## Next
- F14 trading page: done 2026-12-07; prices checked against an in-game Goryr trade screen (exact at relationship 0, Xenoculture 3).
- P1 skill-check odds calculator: done 2026-12-06 (dialogue "Your skill" drop-down; rule in extract notes/research_skill_check.json).
- Check a few ship totals against the in-game stats panel.
- P2: other languages (i18n files already in the extract's data/app/i18n).
- Cloudflare beacon only at public release announcement (A-analytics).
