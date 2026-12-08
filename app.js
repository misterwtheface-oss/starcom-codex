/* Starcom Codex — app.js. Displays window.SC (data/data.js); every rule and number is computed in the extract's
   app-data build, never here (SPEC 2). Routes: #/<section>  and  #/<section>/<kind>/<id> (detail overlay). */
"use strict";
const D = window.SC;
const FEATURES = { internalMissions: false }; // A-feature-toggle: unnamed internal missions stay hidden

// ---------------------------------------------------------------- indexes
const KINDS = {
  tech: D.techs, module: D.modules, ship: D.designs, item: D.items, mission: D.missions, anomaly: D.anomalies,
  convo: D.convos, discovery: D.discoveries, faction: D.factions, region: D.regions, artifact: D.artifacts,
  story: D.stories,
};
const BY = {};
for (const [k, rows] of Object.entries(KINDS)) BY[k] = new Map(rows.map((r) => [r.id, r]));
const RES = new Map(D.ref.resources.map((r) => [r.id, r]));
const SKILL = new Map((D.ui.skills || []).map((s) => [s.id, s]));
function skillTag(id) {
  const s = SKILL.get(id);
  if (!s) return esc(titleCase(id || ""));
  return `<span class="sk" style="color:${s.color}">${s.icon ? `<img class="ri" src="${s.icon}" alt="">` : ""}${esc(s.name)}</span>`;
}
const ACTOR = new Map();
for (const f of D.factions) for (const a of f.actors || []) ACTOR.set(a.id, { ...a, faction: f.id });
const SRC_KIND = { conversation: "convo", player_profile: null };
const backrefs = { moduleInShips: new Map(), storyRows: new Map(), anomalyRegions: new Map(), techGivenBy: new Map() };
for (const d of D.designs) for (const c of d.cells) {
  const s = backrefs.moduleInShips.get(c[0]) || new Set();
  s.add(d.id);
  backrefs.moduleInShips.set(c[0], s);
}
for (const [k, rows] of Object.entries(KINDS)) for (const r of rows) if (r.story) {
  const m = backrefs.storyRows.get(r.story) || [];
  m.push([k, r.id]);
  backrefs.storyRows.set(r.story, m);
}
for (const r of D.regions) for (const e of r.items || []) if (e.anomaly) {
  const l = backrefs.anomalyRegions.get(e.anomaly) || [];
  l.push(r.id);
  backrefs.anomalyRegions.set(e.anomaly, l);
}

// ---------------------------------------------------------------- helpers
const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const ACRO = /\b(Dpe|Ai|Emp|Rp|Dps|Xp|Hud|Ui)\b/g;
const titleCase = (s) => String(s).toLowerCase().replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()).replace(ACRO, (m) => m.toUpperCase());
const shortId = (id) => String(id || "").split(".").slice(1).join(".") || id;
const fmt = (v) => (typeof v === "number" ? (Number.isInteger(v) ? v.toLocaleString() : (+v.toFixed(2)).toLocaleString()) : esc(v));
function nameOf(kind, id) {
  const r = BY[kind] && BY[kind].get(id);
  if (kind === "story") return titleCase(id);
  if (kind === "convo") return r ? `${actorName(r.actor)} · ${titleCase(shortId(id))}` : titleCase(shortId(id));
  if (r && r.name) return r.name;
  if (kind === "region") return titleCase(shortId(id));
  return titleCase(shortId(id).replace(/[:]/g, " "));
}
function actorName(id) {
  const a = ACTOR.get(id);
  return a ? a.name : titleCase(String(id || "").split(":").pop());
}
function link(kind, id, label) {
  if (!id) return "";
  if (!BY[kind] || !BY[kind].has(id)) return `<span class="dead" title="${esc(id)}">${esc(label || nameOf(kind, id))}</span>`;
  return `<a class="ln ln-${kind}" data-open="${kind}:${esc(id)}">${esc(label || nameOf(kind, id))}</a>`;
}
// game text tokens: [CREW_ENGINEERING] -> chip "Engineering officer"; [FORWARD] -> key chip
function gameText(s) {
  return esc(s)
    .replace(/\[CREW_([A-Z_]+)\]/g, (_, k) => `<span class="tok">${titleCase(k)} officer</span>`)
    .replace(/\[([A-Z_0-9]+)\]/g, (_, k) => `<span class="tok key">${titleCase(k)}</span>`)
    .replace(/\n/g, "<br>");
}
function resIcon(id) {
  const r = RES.get(id);
  return r && r.icon ? `<img class="ri" src="${r.icon}" alt="" loading="lazy">` : "";
}
function cost(list) {
  return (list || []).map(([r, n]) => `<span class="cost">${resIcon(r)}${fmt(n)} <small>${esc((RES.get(r) || {}).sym || titleCase(r))}</small></span>`).join(" ");
}
// A-magnitude-bars: one scale per field = max of that field among the rows shown
function scales(rows, fields) {
  const m = {};
  for (const f of fields) m[f.key] = Math.max(1e-9, ...rows.map((r) => Math.abs(+f.get(r) || 0)));
  return m;
}
function bar(v, max, label) {
  const w = Math.max(0, Math.min(100, (Math.abs(+v || 0) / max) * 100));
  return `<span class="mb"><span class="mb-v">${label ?? fmt(v)}</span><span class="mb-t"><span style="width:${w.toFixed(1)}%"></span></span></span>`;
}
const storyName = (s) => titleCase(s);
const thumb = (src, cls = "th") => (src ? `<img class="${cls}" src="${src}" alt="" loading="lazy" decoding="async">` : `<span class="${cls} none"></span>`);

// same-named entries (a ship rebuilt per story) -> one line with each version linked by its story
function groupByName(kind, ids) {
  const g = new Map();
  for (const id of ids) {
    const n = nameOf(kind, id);
    g.set(n, [...(g.get(n) || []), id]);
  }
  return [...g].sort((a, b) => a[0].localeCompare(b[0])).map(([n, l]) => l.length === 1
    ? `<li>${link(kind, l[0])}</li>`
    : `<li>${esc(n)} <small>${l.map((id) => link(kind, id, storyName((BY[kind].get(id) || {}).story || shortId(id)))).join(" · ")}</small></li>`).join("");
}

// ---------------------------------------------------------------- sources + rewards
function srcLine(s) {
  const kind = s.k in SRC_KIND ? SRC_KIND[s.k] : s.k;
  const where = s.k === "player_profile" ? `Starting state (${esc(s.r)} profile)` : kind ? link(kind, s.r) : esc(s.r);
  const VIA = { GiveItemAction: "reward", GiveTech: "reward", DiscoveryAction: "", SpawnDropboxInPath: "container", "DropBoxData (placed container)": "container",
    SetItemDroppableAction: "", ItemTradeableAction: "", SetFlagAction: "", "StartingPlayerProfile.startingFlags": "" };
  const v = s.via in VIA ? VIA[s.via] : s.via && s.via.startsWith("Lua ") ? "dialogue" : s.via;
  const via = v ? ` <small class="via">${esc(v)}</small>` : "";
  const fac = s.f ? ` <small>· ${link("faction", s.f)}</small>` : "";
  return `<li>${where}${fac}${via}</li>`;
}
function srcBlock(title, list) {
  return list && list.length ? `<h4>${title}</h4><ul class="src">${list.map(srcLine).join("")}</ul>` : "";
}
function rewardLine(r) {
  const a = r.a !== undefined ? ` ${esc(r.a)}` : "";
  switch (r.w) {
    case "item": return `Item ${link("item", r.id)}`;
    case "tech": return `Research ${link("tech", r.id)}`;
    case "discovery": return `Discovery ${link("discovery", r.id)}`;
    case "resource": return `${resIcon(r.id)}${esc((RES.get(r.id) || {}).name || titleCase(r.id || ""))}${a}`;
    case "research_points": return `Research points${a}`;
    case "crew_xp": return `Crew XP${a}`;
    case "crew_skill": return `Crew skill ${esc(titleCase(r.s || ""))}${a}`;
    case "ship": return `Ship becomes ${link("ship", r.id)}`;
    case "item_droppable": return `${link("item", r.id)} can drop as loot${r.f ? " from " + link("faction", r.f) : ""}`;
    case "item_tradeable": return `${link("item", r.id)} sold${r.f ? " by " + link("faction", r.f) : ""}`;
    case "timed_stat": return `Temporary stat change`;
    default: return `${esc(r.w)} ${esc(r.id || "")}${a}`;
  }
}
const rewardList = (rw) => (rw && rw.length ? `<h4>Gives</h4><ul class="rw">${rw.map((r) => `<li>${rewardLine(r)}</li>`).join("")}</ul>` : "");

// ---------------------------------------------------------------- hex drawings (cells precomputed by the extract)
const HEX_R = 0.5773503; // flat-top hex: vertical spacing 1, horizontal 0.866 (HexUtil.GetHexPosition)
const CAT_HUE = {
  "Energy Weapons": "#ff7b52", "Other Weapons": "#ffb347", Armor: "#8ea3b8", Propulsion: "#5ad1ff", Energy: "#ffe066",
  Bulkheads: "#6d8196", Cargo: "#b48ef0", Connectors: "#4f6275", Utilities: "#7ee0a8", Derelict: "#7a6a5a",
};
function hexPath(x, z) {
  let d = "";
  for (let k = 0; k < 6; k++) {
    const a = (Math.PI / 3) * k;
    d += `${k ? "L" : "M"}${(x + HEX_R * Math.cos(a)).toFixed(3)} ${(-z + HEX_R * Math.sin(a)).toFixed(3)}`;
  }
  return d + "Z";
}
function hexSvg(cells, opts = {}) {
  const all = cells.flatMap((c) => [...c[1], ...(c[2] || [])]);
  if (!all.length) return "";
  const xs = all.map((h) => h[0]), zs = all.map((h) => -h[1]);
  const pad = 0.7;
  const x0 = Math.min(...xs) - pad, x1 = Math.max(...xs) + pad, y0 = Math.min(...zs) - pad, y1 = Math.max(...zs) + pad;
  let out = "";
  for (const c of cells) {
    const m = BY.module.get(c[0]);
    const fill = (m && CAT_HUE[m.cat]) || (m && m.type === "BRIDGE" ? "#e8f4ff" : "#56687a");
    const title = esc(m ? m.name : c[0]);
    out += `<g class="hx" data-open="module:${esc(c[0])}"><title>${title}</title>` +
      c[1].map((h) => `<path d="${hexPath(h[0], h[1])}" fill="${fill}"/>`).join("") +
      (c[2] || []).map((h) => `<path class="occ" d="${hexPath(h[0], h[1])}"/>`).join("") + "</g>";
  }
  return `<svg class="hexes${opts.small ? " small" : ""}" viewBox="${x0.toFixed(2)} ${y0.toFixed(2)} ${(x1 - x0).toFixed(2)} ${(y1 - y0).toFixed(2)}" role="img">${out}</svg>`;
}

// ---------------------------------------------------------------- skill-check odds (F12)
// Rule from the extract (notes/research_skill_check.json): x = clamp(roll + (skill - difficulty) x perPoint, 0, 1),
// roll uniform 0..1; outcome = min(n - 1, floor(n x (1 - x))) over the n outcomes, best first.
const SKILL_KEY = "sc.skill";
// trading page choices (relationship = the faction's disposition to the player; story scripts move it in 0.5-2 steps)
const TRADE_REL = [["-2", "Hostile (−2)"], ["-1", "Unfriendly (−1)"], ["0", "Neutral (0)"], ["0.5", "Warm (+0.5)"], ["1", "Friendly (+1)"],
  ["1.5", "Friendly (+1.5)"], ["2", "Very friendly (+2)"], ["3", "Allied (+3)"]];
const TRADE_XENO = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 15, 20, 25, 30, 40];
const skillLevel = () => localStorage.getItem(SKILL_KEY) || "";
function outcomeOdds(skill, difficulty, n) {
  const m = (skill - difficulty) * D.ref.crew.skillCheck.perPoint;
  return Array.from({ length: n }, (_, i) => {
    const lo = i === n - 1 ? -Infinity : (n - 1 - i) / n - m; // roll above lo ...
    const hi = i === 0 ? Infinity : (n - i) / n - m; // ... and up to hi picks outcome i
    return Math.max(0, Math.min(1, hi) - Math.max(0, lo));
  });
}
function applyOdds(root) {
  const v = skillLevel();
  for (const el of root.querySelectorAll(".chk .mod")) {
    const d = +el.dataset.d;
    el.textContent = v === "" ? "" : ` · modifier ${(+v - d) * 5 > 0 ? "+" : ""}${(+v - d) * 5}%`; // SkillResponse.cs:23-66
  }
  for (const ol of root.querySelectorAll("ol.outcomes")) {
    const items = [...ol.children];
    const p = v === "" ? [] : outcomeOdds(+v, +ol.dataset.d, items.length);
    items.forEach((li, i) => {
      const b = li.querySelector(":scope > .oc > .odds");
      if (b) b.textContent = v === "" ? "" : ` ${Math.round(p[i] * 100)}%`;
    });
  }
}

// ---------------------------------------------------------------- dialogue tree
function dialogueTree(nodes) {
  if (!nodes || !nodes.length) return "";
  const kids = new Map();
  const byI = new Map(nodes.map((n) => [n.i, n]));
  const byId = new Map(nodes.map((n) => [n.id, n]));
  for (const n of nodes) {
    const l = kids.get(n.p) || [];
    l.push(n);
    kids.set(n.p, l);
  }
  const render = (n, depth) => {
    const ch = kids.get(n.i) || [];
    let head = "";
    if (n.t === "npc") head = `<div class="d-npc">${gameText(n.x || "")}</div>`;
    else if (n.t === "pc") head = `<div class="d-pc">&rsaquo; ${gameText(n.x || "")}</div>`;
    else if (n.t === "check") head = `<div class="d-pc d-check">&rsaquo; ${gameText(n.x || "")} <span class="chk">${skillTag(n.s)} check, difficulty ${fmt(n.d ?? 0)}${n.team ? ", team" : ""}<b class="mod" data-d="${n.d ?? 0}"></b></span></div>`;
    else if (n.t === "link") {
      const tgt = byId.get(n.l);
      head = `<div class="d-link">&#8617; back to: ${esc(((tgt && tgt.x) || "earlier choice").slice(0, 70))}&hellip;</div>`;
    }
    if (n.h) head += `<div class="d-hint">Hint (${skillTag(n.hs)}): ${gameText(n.h)}</div>`;
    if (n.c) head += `<div class="d-cond">Only when a condition is met</div>`;
    if (n.rw) head += `<ul class="rw">${n.rw.map((r) => `<li>${rewardLine(r)}</li>`).join("")}</ul>`;
    let body = "";
    if (n.t === "check" && ch.length) {
      body = `<ol class="outcomes" data-d="${n.d ?? 0}">${ch.map((c, k) => `<li><span class="oc">${k === 0 ? "Best outcome" : k === ch.length - 1 ? "Worst outcome" : "Outcome " + (k + 1)}<b class="odds"></b></span>${render(c, depth + 1)}</li>`).join("")}</ol>`;
    } else if (ch.length) body = ch.map((c) => render(c, depth + 1)).join("");
    if (n.t === "root" || n.t === "group") return body;
    if (depth > 0 && n.t === "pc" && ch.length) return `<details class="d-branch"><summary>${head}</summary>${body}</details>`;
    return head + body;
  };
  const roots = kids.get(-1) || [];
  const pick = nodes.some((n) => n.t === "check")
    ? `<label class="fl skillpick"><span>Your skill</span><select data-skill>${["", ...Array.from({ length: 61 }, (_, i) => String(i))].map((v) => `<option value="${v}"${v === skillLevel() ? " selected" : ""}>${v === "" ? "—" : v}</option>`).join("")}</select></label>` : "";
  return `${pick}<div class="dlg">${roots.map((r) => render(r, 0)).join("")}</div>`;
}

// ---------------------------------------------------------------- sections
const SECTIONS = [
  ["research", "Research"], ["modules", "Modules"], ["ships", "Ships"], ["items", "Items"], ["missions", "Missions"],
  ["anomalies", "Anomalies"], ["discoveries", "Discoveries"], ["factions", "Factions"], ["regions", "Regions"],
  ["artifacts", "Artifacts"], ["conversations", "Conversations"], ["stories", "Story arcs"], ["crew", "Crew"],
  ["trading", "Trading"], ["reference", "Reference"],
];
const state = { section: "research", f: {} };
const storiesOf = (rows) => [...new Set(rows.map((r) => r.story).filter(Boolean))].sort();
function selectHtml(key, label, options, cur) {
  return `<label class="fl"><span>${label}</span><select data-f="${key}">${options.map(([v, l]) => `<option value="${esc(v)}"${v === cur ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`;
}
function storySelect(rows) {
  return selectHtml("story", "Story", [["", "All stories"], ...storiesOf(rows).map((s) => [s, storyName(s)])], state.f.story || "");
}
const query = () => $("#q").value.trim().toLowerCase();
const matches = (kind, r) => {
  const q = query();
  if (!q) return true;
  const hay = SEARCH.get(kind + ":" + r.id) || "";
  return q.split(/\s+/).every((t) => hay.includes(t));
};
const SEARCH = new Map(D.search.map(([k, id, h]) => [k + ":" + id, h]));

function listTable(rows, kind, cols, opts = {}) {
  const sc = scales(rows, cols.filter((c) => c.bar));
  const head = `<div class="lr lh">${opts.thumb ? "<span></span>" : ""}<span>Name</span>${cols.map((c) => `<span class="${c.bar ? "num" : ""}">${esc(c.label)}</span>`).join("")}</div>`;
  const body = rows.map((r) => `<a class="lr" data-open="${kind}:${esc(r.id)}">${opts.thumb ? thumb(opts.thumb(r)) : ""}<span class="nm">${esc(opts.name ? opts.name(r) : nameOf(kind, r.id))}${opts.sub ? `<small>${opts.sub(r)}</small>` : ""}</span>${cols.map((c) => `<span class="${c.bar ? "num" : "tx"}">${c.bar ? bar(c.get(r), sc[c.key], c.fmt ? c.fmt(r) : undefined) : c.get(r) ?? ""}</span>`).join("")}</a>`).join("");
  return `<div class="list" style="--cols:${cols.length}" data-thumb="${opts.thumb ? 1 : 0}">${head}${body || `<p class="empty">Nothing matches.</p>`}</div>`;
}
const sortBy = (rows, key) => rows.slice().sort(key);
const byName = (kind) => (a, b) => nameOf(kind, a.id).localeCompare(nameOf(kind, b.id));

const RENDER = {
  research() {
    const q = query();
    if (q) return listTable(D.techs.filter((t) => matches("tech", t)), "tech", [{ key: "rp", label: "RP", bar: 1, get: (t) => t.rp }]);
    const kids = new Map();
    for (const t of D.techs) {
      const l = kids.get(t.parent || "") || [];
      l.push(t);
      kids.set(t.parent || "", l);
    }
    const max = Math.max(...D.techs.map((t) => t.rp || 0));
    const node = (t) => {
      const ch = kids.get(t.id) || [];
      const row = `<a class="tt${t.br !== undefined ? " br" + t.br : ""}" data-open="tech:${esc(t.id)}"><span class="nm">${esc(t.name)}${t.flag ? ' <small class="hid">hidden</small>' : ""}</span>${bar(t.rp, max)}</a>`;
      return ch.length ? `<details class="tree" open><summary>${row}</summary>${ch.map(node).join("")}</details>` : `<div class="tree leaf">${row}</div>`;
    };
    return `<div class="treebox">${(kids.get("") || []).map(node).join("")}</div>`;
  },
  modules() {
    const cats = [...new Set(D.modules.map((m) => m.cat).filter(Boolean))];
    $("#filters").innerHTML = selectHtml("cat", "Category", [["", "All categories"], ...cats.map((c) => [c, c]), ["-", "Not in shipyard"]], state.f.cat || "") +
      selectHtml("build", "Show", [["", "Buildable"], ["all", "All modules"]], state.f.build || "") +
      selectHtml("sort", "Sort", [["name", "Name"], ["hp", "Health"], ["size", "Size"], ["lvl", "Level"]], state.f.sort || "name");
    let rows = D.modules.filter((m) => matches("module", m) && (state.f.build === "all" || m.build) &&
      (!state.f.cat || (state.f.cat === "-" ? !m.cat : m.cat === state.f.cat)));
    const s = state.f.sort || "name";
    rows = sortBy(rows, s === "name" ? byName("module") : (a, b) => (b[s] || 0) - (a[s] || 0));
    return listTable(rows, "module", [
      { key: "key", label: "Key stat", get: (m) => { const k = (m.stats || []).find((x) => x.v); return k ? `${fmt(k.v)} <small>${esc(k.u)}</small>` : ""; } },
      { key: "hp", label: "Health", bar: 1, get: (m) => m.hp },
    ], { thumb: (m) => m.icon, sub: (m) => esc(m.cat || titleCase(m.type)) + ` · ${fmt(m.size)} hex` });
  },
  ships() {
    $("#filters").innerHTML = selectHtml("src", "Show", [["", "All designs"], ["blueprints", "Premade blueprints"], ["ships", "Ships in the world"]], state.f.src || "") + storySelect(D.designs);
    const rows = sortBy(D.designs.filter((d) => matches("ship", d) && (!state.f.src || d.src === state.f.src) && (!state.f.story || d.story === state.f.story)), byName("ship"));
    return listTable(rows, "ship", [
      { key: "hp", label: "Health", bar: 1, get: (d) => d.tot.maxHealth }, { key: "sp", label: "Speed", bar: 1, get: (d) => d.tot.topSpeed },
      { key: "dps", label: "Plasma DPS", bar: 1, get: (d) => d.tot.plasmaDps },
    ], { sub: (d) => (d.fac ? esc(nameOf("faction", d.fac)) : "") + (d.src === "blueprints" ? " · blueprint" : "") });
  },
  items() {
    $("#filters").innerHTML = storySelect(D.items) + selectHtml("sort", "Sort", [["name", "Name"], ["rp", "Research"], ["value", "Trade value"]], state.f.sort || "name");
    const s = state.f.sort || "name";
    const rows = sortBy(D.items.filter((i) => matches("item", i) && (!state.f.story || i.story === state.f.story)), s === "name" ? byName("item") : (a, b) => (b[s] || 0) - (a[s] || 0));
    return listTable(rows, "item", [{ key: "rp", label: "Research", bar: 1, get: (i) => i.rp }, { key: "v", label: "Value", bar: 1, get: (i) => i.value }],
      { thumb: (i) => i.th, sub: (i) => esc(storyName(i.story)) });
  },
  missions() {
    $("#filters").innerHTML = storySelect(D.missions);
    const rows = sortBy(D.missions.filter((m) => (FEATURES.internalMissions || m.name) && matches("mission", m) && (!state.f.story || m.story === state.f.story)), byName("mission"));
    return listTable(rows, "mission", [{ key: "rw", label: "Rewards", bar: 1, get: (m) => (m.rw || []).length }], { sub: (m) => esc(storyName(m.story)) });
  },
  anomalies() {
    $("#filters").innerHTML = storySelect(D.anomalies);
    const rows = sortBy(D.anomalies.filter((a) => matches("anomaly", a) && (!state.f.story || a.story === state.f.story)), byName("anomaly"));
    return listTable(rows, "anomaly", [{ key: "rw", label: "Rewards", bar: 1, get: (a) => (a.rw || []).length }], { thumb: (a) => a.th, sub: (a) => esc(storyName(a.story)) });
  },
  discoveries() {
    $("#filters").innerHTML = storySelect(D.discoveries);
    const rows = sortBy(D.discoveries.filter((d) => matches("discovery", d) && (!state.f.story || d.story === state.f.story)), byName("discovery"));
    return listTable(rows, "discovery", [{ key: "rp", label: "Research", bar: 1, get: (d) => d.rp }], { sub: (d) => esc(storyName(d.story)) });
  },
  factions() {
    const rows = sortBy(D.factions.filter((f) => matches("faction", f)), byName("faction"));
    return listTable(rows, "faction", [{ key: "a", label: "People", bar: 1, get: (f) => (f.actors || []).length }], {
      thumb: (f) => (f.actors && f.actors[0] && f.actors[0].th) || null, sub: (f) => esc(storyName(f.story)) });
  },
  regions() {
    $("#filters").innerHTML = storySelect(D.regions) + selectHtml("proc", "Kind", [["", "All regions"], ["fixed", "Story regions"], ["proc", "Random regions"]], state.f.proc || "");
    const rows = sortBy(D.regions.filter((r) => matches("region", r) && (!state.f.story || r.story === state.f.story) &&
      (!state.f.proc || (state.f.proc === "proc") === !!r.proc)), byName("region"));
    return listTable(rows, "region", [{ key: "p", label: "Planets", bar: 1, get: (r) => (r.counts || {}).Planet || 0 }, { key: "s", label: "Stars", bar: 1, get: (r) => (r.counts || {}).Star || 0 }],
      { sub: (r) => esc(storyName(r.story)) + (r.proc ? " · random" : "") });
  },
  artifacts() {
    const rows = sortBy(D.artifacts.filter((a) => matches("artifact", a)), byName("artifact"));
    return listTable(rows, "artifact", [{ key: "r", label: "Region", get: (a) => esc(nameOf("region", a.region)) }], { sub: (a) => esc(a.prefab) });
  },
  conversations() {
    $("#filters").innerHTML = storySelect(D.convos);
    const rows = sortBy(D.convos.filter((c) => matches("convo", c) && (!state.f.story || c.story === state.f.story)), byName("convo"));
    return listTable(rows, "convo", [{ key: "n", label: "Lines", bar: 1, get: (c) => (c.dlg || []).filter((n) => n.x).length }], { sub: (c) => esc(storyName(c.story)) });
  },
  stories() {
    const rows = sortBy(D.stories.filter((s) => !query() || (s.id + " " + (s.desc || "")).toLowerCase().includes(query())), (a, b) => a.id.localeCompare(b.id));
    return listTable(rows, "story", [{ key: "n", label: "Entries", bar: 1, get: (s) => (backrefs.storyRows.get(s.id) || []).length }], { sub: (s) => esc(s.desc || "") });
  },
  crew() {
    const c = D.ref.crew;
    const skills = c.skills.descriptions || {};
    return `<section class="panel"><h3>Skills</h3><dl class="kv">${Object.entries(skills).map(([k, v]) => `<dt>${esc(titleCase(k))}</dt><dd>${esc(v)}</dd>`).join("")}</dl></section>
      <section class="panel"><h3>Crew techs</h3>${listTable(c.techs.map((t) => ({ ...t, id: t.techId })), "tech", [
      { key: "skill", label: "Skill", get: (t) => esc(titleCase(String(t.skill).split(" ").pop())) },
      { key: "m", label: "Per crew", bar: 1, get: (t) => t.modifierPer }])}</section>
      <section class="panel"><h3>How crew techs count</h3><dl class="kv">${Object.entries(c.classes).map(([k, v]) => `<dt>${esc(k.replace(/CrewSkillTech|CrewTech/, ""))}</dt><dd>${esc(v.formula || "")}</dd>`).join("")}</dl></section>`;
  },
  trading() {
    const T = D.trade;
    const pick = (k, d) => state.f[k] ?? localStorage.getItem("sc.trade." + k) ?? d;
    const tid = pick("trader", T.traders[0].id), rel = pick("rel", "0"), xeno = pick("xeno", "0");
    const t = T.traders.find((x) => x.id === tid) || T.traders[0];
    $("#filters").innerHTML =
      selectHtml("trader", "Race", T.traders.map((x) => [x.id, nameOf("faction", x.id)]).sort((a, b) => a[1].localeCompare(b[1])), t.id) +
      selectHtml("rel", "Relationship", TRADE_REL.map(([v, l]) => [v, l]), rel) +
      selectHtml("xeno", "Crew Xenoculture", TRADE_XENO.map((v) => [String(v), `${v} total`]), xeno);
    const c = T.cut, cut = c.base + c.spread / Math.pow(c.per, c.scale * (+rel + c.xenoWeight * +xeno)); // TradeManager.cs:109-114
    const f = BY.faction.get(t.id) || {}, cur = RES.get(t.cur) || {};
    const best = new Map(T.res.map((r) => [r.id, r]));
    const money = (v) => `${fmt(v)}${resIcon(t.cur)}`;
    const rows = D.ref.resources.filter((r) => t.res[r.id]).sort((a, b) => (a.order ?? 99) - (b.order ?? 99)).map((r) => {
      const [unit, pref, have] = t.res[r.id], sell = unit / cut, buy = unit * cut;
      const d = buy < 100 ? 2 : 1; // TradeResourceRow.cs:83-90
      const b = best.get(r.id) || {};
      const sc = pref > 0 ? "tg" : pref < 0 ? "tb" : "", bc = pref < 0 ? "tg" : pref > 0 ? "tb" : "";
      return `<div class="lr"><span class="nm">${resIcon(r.id)}${esc(r.sym || r.name)}</span><span class="num">${have.toLocaleString()}</span>
        <span class="num tp"><b class="${sc}">${sell.toFixed(d)}${b.best === t.id ? "★" : ""}</b> / <b class="${bc}">${buy.toFixed(d)}${b.cheap === t.id ? "★" : ""}</b></span></div>`;
    }).join("");
    const where = [...new Set((t.where || []).map((w) => w.k === "anomaly" ? "at " + link("anomaly", w.r) : "by hailing them"))].join(", ");
    const port = f.actors && f.actors[0] && f.actors[0].th;
    const stock = (t.stock || []).map(([id, u, m]) => `<div class="lr"><span class="nm">${link("item", id)}${m ? `<small>added after ${link("mission", m)}</small>` : ""}</span><span class="num">${money(Math.ceil(u * cut))}</span></div>`).join("");
    const buys = (t.buys || []).map(([id, p]) => `<div class="lr"><a class="nm" data-open="item:${esc(id)}">${esc(nameOf("item", id))}</a><span class="num">${money(p)}</span></div>`).join("");
    return `<section class="panel trade"><div class="th-head">${thumb(port)}<div><h3>${link("faction", t.id, nameOf("faction", t.id) + " Trade Currency: " + (cur.name || titleCase(t.cur)) + (cur.sym ? ` (${cur.sym})` : ""))}</h3>
        <small>Trade ${where} · trader's cut ${cut.toFixed(2)}× · ${t.buys ? "buys artifacts" : "doesn't buy artifacts"}</small></div></div>
      <div class="list" style="--cols:2"><div class="lr lh"><span>Resource</span><span class="num">They have ≈</span><span class="num">Our Sell / Buy Price</span></div>${rows}</div>
      <p class="tnote"><b class="tg">Yellow</b> = good deal here (they pay extra / sell cheap) · <b class="tb">Red</b> = bad deal here · ★ = best in the game.
        If the game shows a higher price than this, they are short of it: sell it, don't buy it. That lasts the whole save.</p></section>
      ${stock ? `<section class="panel"><h3>Artifacts for sale</h3><div class="list" style="--cols:1">${stock}</div></section>` : ""}
      ${buys ? `<section class="panel"><h3>Artifacts they buy</h3><p class="tnote">Fixed prices: relationship and Xenoculture don't change them.</p><div class="list" style="--cols:1">${buys}</div></section>` : ""}`;
  },
  reference() {
    const r = D.ref;
    const res = r.resources.slice().sort((a, b) => (a.order ?? 99) - (b.order ?? 99));
    return `<section class="panel"><h3>Resources</h3><div class="list" style="--cols:2"><div class="lr lh"><span>Name</span><span>Symbol</span><span class="num">Trade value</span></div>${res.map((x) => `<div class="lr"><span class="nm">${resIcon(x.id)}${esc(x.name)}</span><span class="tx">${esc(x.sym || "")}</span><span class="num">${bar(x.value, Math.max(...res.map((y) => y.value || 0)))}</span></div>`).join("")}</div></section>
      ${weaponPanel()}
      <section class="panel"><h3>How stat bonuses work</h3><dl class="kv"><dt>Percent stats</dt><dd>${esc(r.rules["mult(v)"])}</dd><dt>Chance stats</dt><dd>${esc(r.rules["asym(v)"])}</dd><dt>Stacking</dt><dd>${esc(r.rules.stacking || "")}</dd></dl></section>
      <section class="panel"><h3>Ship stats panel</h3><dl class="kv">${r.shown.filter((s) => s.name).map((s) => `<dt>${esc(s.name)}</dt><dd>${esc(s.tooltip || "")}</dd>`).join("")}</dl></section>
      <section class="panel"><h3>Stats</h3><div class="list" style="--cols:2"><div class="lr lh"><span>Stat</span><span>Kind</span><span>Effect</span></div>${r.stats.filter((s) => !s.hidden).map((s) => `<div class="lr"><span class="nm">${esc(titleCase(s.id))}</span><span class="tx">${esc(String(s.kind || "").replace(/_/g, " "))}</span><span class="tx">${esc(s.formula || "")}</span></div>`).join("")}</div></section>
      <section class="panel"><h3>Shipyard categories</h3><dl class="kv">${r.cats.map((c) => `<dt>${esc(c.displayName)}</dt><dd>${c.moduleTypes.map(titleCase).join(", ")}</dd>`).join("")}</dl></section>`;
  },
};

// global search (section select "All")
function searchAll() {
  const q = query();
  if (!q) return `<p class="empty">Type to search every entry, description, dialogue line and mission log.</p>`;
  const terms = q.split(/\s+/);
  const groups = new Map();
  for (const [k, id, h] of D.search) {
    if (k === "mission" && !FEATURES.internalMissions && !(BY.mission.get(id) || {}).name) continue;
    if (!terms.every((t) => h.includes(t))) continue;
    const l = groups.get(k) || [];
    if (l.length < 60) l.push([id, h]);
    groups.set(k, l);
  }
  const LABEL = { tech: "Research", module: "Modules", item: "Items", ship: "Ships", mission: "Missions", anomaly: "Anomalies", discovery: "Discoveries", faction: "Factions", region: "Regions", artifact: "Artifacts", convo: "Conversations" };
  if (!groups.size) return `<p class="empty">Nothing matches.</p>`;
  return [...groups].map(([k, l]) => `<section class="panel"><h3>${LABEL[k] || k}</h3>${l.map(([id, h]) => {
    const i = h.indexOf(terms[0]);
    const snip = i > 40 ? "…" + h.slice(i - 40, i + 80) : h.slice(0, 120);
    return `<a class="sr" data-open="${k}:${esc(id)}"><span class="nm">${esc(nameOf(k, id))}</span><small>${esc(snip)}</small></a>`;
  }).join("")}</section>`).join("");
}

// ---------------------------------------------------------------- details
const weaponName = (kind, type) => ((D.weapons[kind] || []).find((w) => w.type === type) || { name: titleCase(type || "") }).name;
function weaponPanel() {
  const W = D.weapons;
  const who = (w) => w.player ? (w.tech ? `needs ${link("tech", w.tech)}` : "from the start") : "enemy only";
  const ammo = (w) => w.resource ? ` · 1 ${esc((RES.get(w.resource) || {}).name || titleCase(w.resource))} per ${fmt(w.perResource)}` : "";
  const table = (rows, cols) => `<div class="list" style="--cols:${cols.length}"><div class="lr lh"><span>Type</span>${cols.map((c) => `<span class="num">${c[0]}</span>`).join("")}</div>${rows.map((w) => `<div class="lr"><span class="nm">${esc(w.name)}<small>${who(w)}${ammo(w)}</small></span>${cols.map((c) => `<span class="num">${bar(c[1](w), Math.max(...rows.map((x) => c[1](x) || 0)))}</span>`).join("")}</div>`).join("")}</div>`;
  const special = W.missile.filter((w) => w.emp || w.radiation || w.overrideTech).map((w) => [w.name, [
    w.emp ? `Radius ${fmt(w.emp.radius)}: −${fmt(w.emp.energyPenalty)} energy production fading over ${fmt(w.emp.duration)} s, up to ${fmt(w.emp.shieldDischarge)} shield damage.` : "",
    w.radiation ? `Cloud radius ${fmt(w.radiation.range)} for ${fmt(w.radiation.duration)} s; hurts your crew only.` : "",
    w.overrideTech ? `Enemies swap a normal shot for this one by chance (${link("tech", w.overrideTech)})${w.givenTo && w.givenTo.length ? `: ${w.givenTo.map((f) => link("faction", f)).join(", ")}` : ""}.` : "",
  ].filter(Boolean).join(" ")]);
  return `<section class="panel"><h3>Missile types</h3>${table(W.missile, [["Damage", (w) => w.damage], ["Range", (w) => w.range], ["Blast", (w) => w.blastRadius]])}
    ${kv(special)}</section>
    <section class="panel"><h3>Fixed gun types</h3>${table(W.fixed, [["Dmg / energy", (w) => w.dpe], ["Shots/s", (w) => w.fireRate], ["Range", (w) => w.range]])}
    ${kv(W.fixed.filter((w) => w.epsMultiplier !== 1 || w.falloff).map((w) => [w.name, `${w.epsMultiplier !== 1 ? `${fmt(w.epsMultiplier)}× energy and damage per shot` : ""}${w.falloff ? "; damage falls to 5% over its range" : ""}`]))}</section>
    <section class="panel"><h3>Fighter squadrons</h3>${table(W.fighter, [["Attack range", (w) => w.attackRange]])}
    ${kv(W.fighter.filter((w) => w.suicide).map((w) => [w.name, "Drones dive into the target and explode"]))}</section>`;
}
const kv = (pairs, skin = "") => `<dl class="kv${skin ? " " + skin : ""}">${pairs.filter((p) => p[1] !== undefined && p[1] !== null && p[1] !== "").map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v}</dd>`).join("")}</dl>`;
const DETAIL = {
  tech(t) {
    const mods = (t.mods || []).map((m) => `${esc(titleCase(m.stat))} ${m.modifier > 0 ? "+" : ""}${fmt(m.modifier)}`).join("<br>");
    return `<p class="desc">${gameText(t.desc || "")}</p>${kv([["Research cost", fmt(t.rp) + " RP"], ["Requires", t.parent ? link("tech", t.parent) : "—"], ["Stat bonus", mods]])}
      ${t.kids ? `<h4>Leads to</h4><ul class="links">${t.kids.map((k) => `<li>${link("tech", k)}</li>`).join("")}</ul>` : ""}
      ${t.unlocks ? `<h4>Unlocks modules</h4><ul class="links">${t.unlocks.map((m) => `<li>${link("module", m)}</li>`).join("")}</ul>` : ""}
      ${t.flag ? `<h4>Hidden until</h4><p class="note">Flag ${esc(t.flag)} is set by:</p><ul class="src">${(t.unhid || []).map(srcLine).join("") || "<li>nothing in the game content</li>"}</ul>` : ""}
      ${srcBlock("Also given by", t.given)}`;
  },
  module(m) {
    const ships = [...(backrefs.moduleInShips.get(m.id) || [])];
    return `<div class="split">${m.icon ? `<img class="hero icon" src="${m.icon}" alt="">` : ""}${hexSvg([[m.id, m.fp.h, m.fp.o]], { small: true })}</div>
      <p class="desc">${gameText(m.desc || "")}</p>
      ${kv([["Category", esc(m.cat || "Not in shipyard")], ["Type", esc(titleCase(m.type))], ["Level", m.lvl], ["Hexes", fmt(m.size)], ["Health", fmt(m.hp)], ["Mass", fmt(m.mass)],
        ["Limit per ship", m.limit ? fmt(m.limit) : undefined], ["Rotatable", m.rot ? undefined : "No"], ["Requires research", m.tech ? link("tech", m.tech) : "—"],
        ["Buildable", m.build ? "Yes" : "No (developer / experimental)"], ["Build cost", cost(m.cost)]], "mod")}
      ${m.stats ? `<h4>Stats (base)</h4>${kv(m.stats.map((s) => [s.l.startsWith("stat_") ? s.l : titleCase(s.l), `${fmt(s.v)} <small>${esc(s.u)}</small>`]), "mod")}` : ""}
      ${ships.length ? `<h4>Used in ${ships.length} designs</h4><ul class="links">${groupByName("ship", ships)}</ul>` : ""}`;
  },
  ship(d) {
    const t = d.tot;
    const counts = new Map();
    for (const c of d.cells) counts.set(c[0], (counts.get(c[0]) || 0) + 1);
    return `${d.img ? `<img class="hero" src="${d.img}" alt="" loading="lazy">` : ""}${hexSvg(d.cells)}
      ${kv([["Faction", d.fac ? link("faction", d.fac) : undefined], ["Story", link("story", d.story)], ["Hull", `${fmt(t.hullSizeUsed)} / ${fmt(t.hullSizeCap)}`], ["Bridge", link("module", t.bridge)],
        ["Health", fmt(t.maxHealth)], ["Mass", fmt(t.mass)], ["Thrust", fmt(t.thrust)], ["Top speed", fmt(t.topSpeed)], ["Turn rate", fmt(t.turnRate) + "°/s"],
        ["Energy", `${fmt(t.energyProduction)} GJ/s, ${fmt(t.energyReserves)} GJ stored`], ["Shields", t.shieldMax ? fmt(t.shieldMax) : undefined],
        ["Plasma DPS", t.plasmaDps ? fmt(t.plasmaDps) : undefined],
        ["Fixed gun DPS", t.fixedDps ? `${fmt(t.fixedDps)} <small>${esc(weaponName("fixed", t.fixedType))}</small>` : undefined],
        ["Missiles", t.missileMax ? `${fmt(t.missileMax)} max, ${fmt(t.missileProd)}/s <small>${esc(weaponName("missile", t.missileType))}, ${fmt(t.missileDamage)} dmg each</small>` : undefined],
        ["Crew", t.crew ? fmt(t.crew) : undefined], ["Build cost", cost(Object.entries(t.buildCost || {}))]], "mod")}
      <p class="note">Base values: no research, faction or crew bonuses; full health.</p>
      <h4>${d.cells.length} modules</h4><ul class="links">${[...counts].map(([m, n]) => `<li>${link("module", m)}${n > 1 ? ` <small>×${n}</small>` : ""}</li>`).join("")}</ul>`;
  },
  item(i) {
    return `${i.img ? `<img class="hero item" src="${i.img}" alt="" loading="lazy">` : ""}<p class="desc">${gameText(i.desc || "")}</p>
      ${i.ana ? `<h4>Analysis</h4><p class="desc">${gameText(i.ana)}</p>` : ""}
      ${kv([["Research when analysed", i.rp ? fmt(i.rp) + " RP" : undefined], ["Trade value", fmt(i.value)], ["Sellable", i.sell ? "Yes" : "No"], ["Story", link("story", i.story)],
        ["Tags", (i.tags || []).map(titleCase).join(", ")], ["Sold at start by", i.trader ? link("faction", i.trader) : undefined]])}
      ${srcBlock("Given by", i.given)}${srcBlock("Drops as loot after", i.drop)}${srcBlock("Becomes tradeable after", i.trade)}${srcBlock("Taken by", i.taken)}`;
  },
  mission(m) {
    return `<p class="desc">${gameText(m.desc || "")}</p>${kv([["Story", link("story", m.story)], ["Steps", m.nodes]])}${rewardList(m.rw)}
      ${m.log && m.log.length ? `<h4>Mission log</h4><ol class="log">${m.log.map((l) => `<li><small>${esc(titleCase(l[1].split("->")[0].replace(/^MISSION_DETAIL_?/, "objective ")))}</small>${gameText(l[2])}</li>`).join("")}</ol>` : ""}`;
  },
  anomaly(a) {
    const regs = backrefs.anomalyRegions.get(a.id) || [];
    return `${a.img ? `<img class="hero" src="${a.img}" alt="" loading="lazy">` : ""}
      ${kv([["Story", link("story", a.story)], ["Environment", a.env ? esc(titleCase(a.env)) : undefined], ["Found in", regs.map((r) => link("region", r)).join(", ") || undefined],
        ["Random spawn chance", a.prob ? fmt(a.prob) : undefined]])}${rewardList(a.rw)}<h4>Dialogue</h4>${dialogueTree(a.dlg)}`;
  },
  convo(c) {
    const a = ACTOR.get(c.actor);
    return `${a && a.img ? `<img class="hero face" src="${a.img}" alt="" loading="lazy">` : ""}${kv([["Speaker", esc(actorName(c.actor))], ["Faction", a ? link("faction", a.faction) : undefined], ["Story", link("story", c.story)]])}
      ${rewardList(c.rw)}<h4>Dialogue</h4>${dialogueTree(c.dlg)}`;
  },
  discovery(d) {
    return `<p class="desc">${gameText(d.desc || "")}</p>${kv([["Research", fmt(d.rp) + " RP"], ["Story", link("story", d.story)]])}${srcBlock("Discovered through", d.given)}`;
  },
  faction(f) {
    const stats = Object.entries(f.stats || {}).map(([k, v]) => `${esc(titleCase(k))} ${v > 0 ? "+" : ""}${fmt(v)}`).join("<br>");
    const prefs = Object.entries(f.resPref || {}).map(([k, v]) => `${resIcon(k)}${esc((RES.get(k) || {}).name || k)} ${v > 0 ? "+" : ""}${fmt(v)}%`).join("<br>");
    const ships = D.designs.filter((d) => d.fac === f.id);
    return `${f.actors && f.actors.length ? `<div class="faces">${f.actors.map((a) => `<figure>${thumb(a.th, "face-th")}<figcaption>${esc(a.name)}</figcaption></figure>`).join("")}</div>` : ""}
      ${kv([["Story", link("story", f.story)], ["Trades in", f.trade && f.trade !== "NULL" ? resIcon(f.trade) + esc((RES.get(f.trade) || {}).name || f.trade) : undefined],
        ["Module health", f.hpx && f.hpx !== 1 ? "×" + fmt(f.hpx) : undefined], ["Loot drops", f.dropx && f.dropx !== 1 ? "×" + fmt(f.dropx) : undefined],
        ["Missiles", f.missile && f.missile !== "DEFAULT" ? esc(titleCase(f.missile)) : undefined], ["Fighters", f.fighter && f.fighter !== "DEFAULT" ? esc(titleCase(f.fighter)) : undefined],
        ["Stat profile", stats], ["Pays more / less for", prefs]])}
      ${ships.length ? `<h4>Ships</h4><ul class="links">${groupByName("ship", ships.map((s) => s.id))}</ul>` : ""}`;
  },
  region(r) {
    const TYPE = { Planet: "Planets", Star: "Stars", CelestialArtifact: "Artifacts", ShipSpawner: "Ships and stations", Flinger: "Flingers", WarpNexus: "Warp nexus", RandomStarSystem: "Random systems",
      ObstacleField: "Obstacle fields", StartingSphere: "Faction spheres", Comet: "Comets", Wormhole: "Wormholes", Blackhole: "Black holes", DropBox: "Containers", EncounterSpawner: "Encounters", DistortionEddy: "Distortion eddies",
      MarkerPersistent: "Markers", WormholeStabilizer: "Wormhole stabilizers", VisiblePersistent: "Other objects" };
    const groups = new Map();
    for (const e of r.items || []) {
      const l = groups.get(e.type) || [];
      l.push(e);
      groups.set(e.type, l);
    }
    const line = (e) => {
      // ids starting with "#" are generated by the editor; show the object's own name or its prefab instead
      const own = e.name || (e.id && !e.id.startsWith("#") ? titleCase(shortId(e.id)) : null);
      const bits = [esc(own || (e.station && titleCase(e.station)) || e.prefab || e.type)];
      if (e.anomaly) bits.push(link("anomaly", e.anomaly));
      if (e.scanDiscovery) bits.push(link("discovery", e.scanDiscovery));
      if (e.shipDesign) bits.push(link("ship", e.shipDesign));
      if (e.factionId) bits.push(link("faction", e.factionId));
      if (e.itemId) bits.push(link("item", e.itemId));
      return `<li>${bits.join(" · ")} <small>sector ${esc((e.sector || []).join(","))}</small></li>`;
    };
    return `<p class="desc">${esc(r.desc || "")}</p>${kv([["Story", link("story", r.story)], ["Placement", r.proc ? "Placed at random while exploring" : "Placed by the story"], ["Sectors", r.sectors]])}
      <p class="note">Regions are placed relative to the player during play, so map positions differ per game; sectors are offsets inside the region.</p>
      ${[...groups].map(([t, l]) => `<h4>${esc(TYPE[t] || t.replace(/([a-z])([A-Z])/g, "$1 $2"))} (${l.length})</h4><ul class="src">${l.map(line).join("")}</ul>`).join("")}`;
  },
  artifact(a) {
    const an = BY.anomaly.get(a.anomaly);
    return `${an && an.img ? `<img class="hero" src="${an.img}" alt="" loading="lazy">` : ""}${kv([["Structure", esc(a.prefab)], ["Region", link("region", a.region)], ["Story", link("story", a.story)], ["Anomaly", link("anomaly", a.anomaly)]])}
      ${an ? rewardList(an.rw) : ""}`;
  },
  story(s) {
    const rows = backrefs.storyRows.get(s.id) || [];
    const LABEL = { tech: "Research", module: "Modules", ship: "Ships", item: "Items", mission: "Missions", anomaly: "Anomalies", convo: "Conversations", discovery: "Discoveries", faction: "Factions", region: "Regions", artifact: "Artifacts" };
    const groups = new Map();
    for (const [k, id] of rows) {
      if (k === "story" || (k === "mission" && !FEATURES.internalMissions && !(BY.mission.get(id) || {}).name)) continue;
      const l = groups.get(k) || [];
      l.push(id);
      groups.set(k, l);
    }
    return `<p class="desc">${esc(s.desc || "")}</p>${kv([["Started by", esc(s.by || "")], ["Needs", (s.deps || []).map((x) => link("story", x)).join(", ")]])}
      ${[...groups].map(([k, l]) => `<h4>${LABEL[k] || k} (${l.length})</h4><ul class="links">${l.map((id) => `<li>${link(k, id)}</li>`).join("")}</ul>`).join("")}`;
  },
};

// ---------------------------------------------------------------- overlay + routing (layer-aware Back)
const overlayScroll = new Map();
let appNav = false; // a Back that would leave the app (detail opened from an outside link) goes to the list instead
function openDetail(kind, id) {
  appNav = true;
  location.hash = `#/${state.section}/${kind}/${encodeURIComponent(id)}`;
}
function renderOverlay(kind, id) {
  const root = $("#overlay-root");
  const r = BY[kind] && BY[kind].get(id);
  if (!r) {
    root.classList.add("hidden");
    return;
  }
  const img = kind === "module" ? r.icon : kind === "item" ? r.th : null;
  root.innerHTML = `<div class="ov-back" data-close></div><article class="ov panel" role="dialog" aria-label="${esc(nameOf(kind, id))}">
    <header class="ov-h"><button class="back" data-close aria-label="Back">&#8249;</button>${img ? thumb(img, "ov-ic") : ""}<h2>${esc(nameOf(kind, id))}</h2></header>
    <div class="ov-b">${DETAIL[kind](r)}</div></article>`;
  root.classList.remove("hidden");
  applyOdds(root);
  const b = $(".ov-b", root);
  b.scrollTop = overlayScroll.get(location.hash) || 0;
  b.addEventListener("scroll", () => overlayScroll.set(location.hash, b.scrollTop), { passive: true });
  document.body.classList.add("ov-open");
}
function closeOverlay() {
  $("#overlay-root").classList.add("hidden");
  document.body.classList.remove("ov-open");
}
function closeLayer() {
  if (appNav) history.back();
  else location.hash = `#/${state.section}`;
}
let lastList = "";
function route() {
  const parts = location.hash.replace(/^#\/?/, "").split("/");
  const sec = parts[0] && (parts[0] === "all" || SECTIONS.some((s) => s[0] === parts[0])) ? parts[0] : "research";
  if (sec !== state.section) {
    state.section = sec;
    state.f = {};
  }
  $("#section").value = sec;
  renderList();
  if (parts.length >= 3) renderOverlay(parts[1], decodeURIComponent(parts.slice(2).join("/")));
  else closeOverlay();
}
function renderList() {
  const main = $("#main");
  $("#filters").innerHTML = "";
  const html = state.section === "all" ? searchAll() : RENDER[state.section]();
  const key = state.section + "|" + JSON.stringify(state.f) + "|" + query();
  if (html !== lastList) {
    const y = window.scrollY; // A-no-scroll-reset
    main.innerHTML = html;
    if (key.split("|")[0] === lastKey.split("|")[0]) window.scrollTo(0, y);
    lastList = html;
  }
  lastKey = key;
  $("#filters").classList.toggle("hidden", !$("#filters").innerHTML);
}
let lastKey = "";

if (D.ui.logo) $(".brand").innerHTML = `<img src="${D.ui.logo}" alt="Starcom"><span> Codex</span>`;
$("#section").innerHTML = [["all", "Search all"], ...SECTIONS].map(([k, l]) => `<option value="${k}">${esc(l)}</option>`).join("");
$("#section").addEventListener("change", (e) => (location.hash = `#/${e.target.value}`));
let qTimer;
$("#q").addEventListener("input", () => {
  clearTimeout(qTimer);
  qTimer = setTimeout(renderList, 120);
});
$("#filters").addEventListener("change", (e) => {
  const k = e.target.dataset.f;
  if (!k) return;
  state.f[k] = e.target.value;
  if (state.section === "trading") localStorage.setItem("sc.trade." + k, e.target.value); // remembered between visits
  renderList();
});
document.addEventListener("change", (e) => {
  if (!e.target.matches("select[data-skill]")) return;
  localStorage.setItem(SKILL_KEY, e.target.value);
  for (const s of document.querySelectorAll("select[data-skill]")) s.value = e.target.value;
  applyOdds(document); // in place: no re-render, no scroll jump (A-no-scroll-reset)
});
document.addEventListener("click", (e) => {
  const o = e.target.closest("[data-open]");
  if (o) {
    e.preventDefault();
    const [kind, ...rest] = o.dataset.open.split(":");
    openDetail(kind, rest.join(":"));
    return;
  }
  if (e.target.closest("[data-close]")) {
    e.preventDefault();
    closeLayer();
  }
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !$("#overlay-root").classList.contains("hidden")) closeLayer();
});
addEventListener("hashchange", route);
route();
