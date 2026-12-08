"""Build the Starcom Codex's shipped data + assets from the sibling ../_starcom_extract datamine.

usage: python tools/build_data.py [--strict] [--force] [--include-test]

In:   ../_starcom_extract/data/app/*.json (built there by tools/build_app_data.py: every rule and formula is computed
      there, the app only displays), ../_starcom_extract/data/ui/ui_survey.json (game UI: fonts, palette, panels),
      art referenced by those files (paths relative to the extract root).
Out:  data/data.js (window.SC, SPEC 3), data/provenance.json, assets/ (img, th, icon, ui, fonts, app),
      precache-list.json, manifest.webmanifest; then ../tools/app/stamp_cache.py.
Guards (A-provenance-guards): unknown cross-reference ids, art that does not ship, data over budget. --strict exits 1
on any error. Campaign only (SPEC 2) unless --include-test.
"""
import hashlib
import json
import os
import re
import subprocess
import sys

APP = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WS = os.path.dirname(APP)
X = os.path.join(WS, '_starcom_extract')
DATA = os.path.join(X, 'data', 'app')
sys.path.insert(0, os.path.join(WS, 'tools', 'app'))
from assets import Shipper  # noqa: E402
import pwa  # noqa: E402

STRICT = '--strict' in sys.argv
TEST = '--include-test' in sys.argv
sh = Shipper(APP, X, force='--force' in sys.argv)
errors = sh.errors
BUDGET = 3_500_000


def load(name):
    with open(os.path.join(DATA, f'{name}.json'), encoding='utf-8') as f:
        return json.load(f)


def keep(row):
    return TEST or row.get('campaign', True)


shipped = []


def art(ref, group, size, q=82, th=128):
    """{path, source} from the extract -> (img url, thumb url); painted art lossy (SPEC 2)."""
    if not ref:
        return None, None
    name = re.sub(r'[^A-Za-z0-9_-]+', '_', os.path.splitext(ref['path'].split('/', 3)[-1])[0])[-60:]
    img = sh.ship(ref['path'], group, name=name, size=size, quality=q)
    t = sh.ship(ref['path'], group + '-th', name=name, size=th, quality=80) if th else None
    out = (sh.ver(img), sh.ver(t))
    shipped.extend(u for u in out if u)
    return out


def icon(ref, group, size):
    if not ref:
        return None
    rel = sh.ship(ref['path'], group, size=size)
    u = sh.ver(rel)
    if u:
        shipped.append(u)
    return u


def clean(d):
    # drop empty fields; 0 stays (0 == False in Python, so no `in (..., False)` test)
    return {k: v for k, v in d.items() if not (v is None or v is False or (isinstance(v, (str, list, dict)) and not v))}


def src_list(lst):
    out = []
    for s in lst:
        if not keep(s):
            continue
        out.append(clean({'k': s.get('kind'), 'r': s.get('ref'), 'via': s.get('via'), 'f': s.get('faction') or s.get('factionId'),
                          'n': s.get('node')}))
    return out


meta = load('meta')
techs_x, modules_x, items_x, designs_x = load('techs'), load('modules'), load('items'), load('designs')
missions_x, anomalies_x, convos_x, disc_x = load('missions'), load('anomalies'), load('conversations'), load('discoveries')
factions_x, regions_x, artifacts_x, stories_x = load('factions'), load('regions'), load('artifacts'), load('stories')
display_x, crew_x, weapons_x = load('display'), load('crew'), load('weapons')

# ---------------------------------------------------------------- rows

techs = [clean({'id': t['id'], 'name': t['name'], 'desc': t['description'], 'rp': t['researchPoints'], 'parent': t['parent'],
                'kids': t['children'], 'mods': t['modifiers'], 'unlocks': t['unlocksModules'], 'flag': t['requiredFlag'],
                'given': src_list(t['sources'].get('given', [])), 'unhid': src_list(t['sources'].get('unhiddenBy', [])),
                'color': t.get('hexColor')}) for t in techs_x]

res_icon = {}
resources = []
for r in display_x['resources']:
    u = icon(r.get('icon'), 'icon', 64)
    res_icon[r['id']] = u
    resources.append(clean({'id': r['id'], 'name': r['name'], 'sym': r.get('symbol'), 'tip': r.get('tooltip'),
                            'value': r.get('trade_value'), 'icon': u, 'hidden': not r.get('displayInUI', True),
                            'order': r.get('ui_order')}))

modules = []
for m in modules_x:
    modules.append(clean({
        'id': m['id'], 'name': m['name'], 'desc': m.get('description'), 'type': m['moduleType'], 'cat': m.get('category'),
        'lvl': m.get('level'), 'size': m['size'], 'hp': m['maxHealth'], 'mass': m['mass'], 'limit': m.get('limit'),
        'cost': [[c['resource'], c['amount']] for c in m.get('buildCost', [])], 'tech': m.get('techPrerequisite'),
        'build': m.get('normallyBuildable'), 'icon': icon(m.get('icon'), 'mod', 128), 'stats': [
            clean({'l': s['label'], 'v': s['value'], 'u': s['unit'], 'k': s['key']}) for s in m['stats']],
        'fp': m['footprint'], 'rot': not m.get('nonRotatable')}))

items = []
for i in items_x:
    if not keep(i):
        continue
    img, th = art(i.get('image'), 'item', 320, q=85, th=96)
    s = i['sources']
    items.append(clean({'id': i['id'], 'name': i['name'], 'desc': i.get('description'), 'ana': i.get('analysisText'),
                        'rp': i.get('researchPoints'), 'value': i.get('tradeValue'), 'sell': i.get('sellable'),
                        'tags': i.get('tags'), 'story': i['story'], 'img': img, 'th': th,
                        'given': src_list(s.get('given', [])), 'drop': src_list(s.get('droppable', [])),
                        'trade': src_list(s.get('tradeable', [])), 'taken': src_list(s.get('takenBy', [])),
                        'trader': s.get('startingTrader')}))

designs = []
for d in designs_x:
    if not keep(d):
        continue
    img = None
    if d.get('image'):
        img, _ = art(d['image'], 'bp', 512, q=85, th=0)
    designs.append(clean({'id': d['id'], 'name': d.get('name'), 'src': d['source'], 'fac': d.get('defaultFactionId'),
                          'story': d['story'], 'ai': d.get('agentProfile'), 'tot': d['totals'], 'img': img,
                          'cells': [[c['m'], c['h'], c['o']] if c['o'] else [c['m'], c['h']] for c in d['cells']]}))


def rewards(lst):
    return [clean({'w': r['what'], 'id': r.get('id'), 'a': r.get('amount'), 'via': r.get('via'), 'f': r.get('factionId') or r.get('faction')})
            for r in lst]


def dialog(nodes):
    return [clean({'i': n['i'], 'p': n['p'], 't': n['t'], 'x': n.get('text'), 's': n.get('skill'), 'd': n.get('difficulty'),
                   'team': n.get('team'), 'h': n.get('hint'), 'hs': n.get('hintSkill'), 'l': n.get('link'), 'id': n.get('id'),
                   'c': n.get('conditional'), 'rw': rewards(n.get('rewards', []))}) for n in nodes]


missions = [clean({'id': m['id'], 'name': m.get('name'), 'desc': m.get('startingDescription'), 'story': m['story'],
                   'log': [[l['node'], l['kind'], l['text']] for l in m.get('log', [])], 'rw': rewards(m.get('rewards', [])),
                   'inlog': m.get('startInLog'), 'nodes': m.get('nodes')}) for m in missions_x if keep(m)]

anomalies = []
for a in anomalies_x:
    if not keep(a):
        continue
    img, th = art(a.get('image'), 'anom', 960)
    anomalies.append(clean({'id': a['id'], 'name': a.get('name'), 'story': a['story'], 'img': img, 'th': th,
                            'env': a.get('environment') if a.get('environment') != 'NONE' else None,
                            'prob': a.get('probability'), 'auto': a.get('autoAdd'), 'rw': rewards(a.get('rewards', [])),
                            'dlg': dialog(a.get('dialogue', []))}))

convos = [clean({'id': c['id'], 'actor': c.get('actorId'), 'story': c['story'], 'rw': rewards(c.get('rewards', [])),
                 'dlg': dialog(c.get('dialogue', []))}) for c in convos_x if keep(c)]

discoveries = [clean({'id': d['id'], 'name': d['name'], 'desc': d.get('description'), 'rp': d.get('researchPoints'),
                      'story': d['story'], 'given': src_list(d['sources'].get('given', []))}) for d in disc_x if keep(d)]

factions = []
for f in factions_x:
    if not keep(f):
        continue
    actors = []
    for a in f.get('actors', []):
        img, th = art(a.get('portrait'), 'face', 512, th=128)
        actors.append(clean({'id': a['id'], 'name': a['name'], 'img': img, 'th': th}))
    factions.append(clean({'id': f['id'], 'name': f.get('name') or f['id'].split('.', 1)[1].replace('_', ' ').title(),
                           'named': bool(f.get('name')), 'story': f['story'], 'trade': f.get('tradeResource'),
                           'stock': f.get('baseResourceQty'), 'hpx': f.get('moduleHealthMultiplier'),
                           'dropx': f.get('dropMultiplier'), 'missile': f.get('missileType'), 'gun': f.get('fixedType'),
                           'fighter': f.get('fighterType'), 'stats': f.get('statModifiers'), 'resPref': f.get('resourcePreferences'),
                           'tagPref': f.get('itemTagPreferences'), 'actors': actors,
                           'enc': [e['id'] for e in f.get('encounters', [])]}))

regions = [clean({'id': r['id'], 'story': r['story'], 'desc': r.get('description'), 'proc': r.get('procedural'),
                  'freq': r.get('frequency'), 'sectors': r.get('sectors'), 'counts': r.get('counts'),
                  'items': [clean({k: e.get(k) for k in ('type', 'id', 'name', 'prefab', 'anomaly', 'station', 'scanDiscovery',
                                                           'factionId', 'shipDesign', 'itemId', 'destinationId', 'sector')})
                            for e in r['contents'] if e['type'] not in ('Music', 'Marker', 'EnvironmentInfluence')]})
           for r in regions_x if keep(r)]

artifacts = [clean({'id': a['id'], 'name': a['name'], 'prefab': a['prefab'], 'region': a['region'], 'story': a['story'],
                    'anomaly': a.get('anomaly')}) for a in artifacts_x if keep(a)]

stories = [clean({'id': s['story'], 'desc': s.get('description'), 'deps': s.get('dependencies'), 'by': s.get('startedBy')})
           for s in stories_x if keep(s)]

ref = {'stats': display_x['stats'], 'shown': display_x['displayed_stats'], 'cats': display_x['module_categories'],
       'types': display_x['module_types'], 'rules': display_x['percentile_rules'], 'units': display_x['units'],
       'resources': resources, 'crew': crew_x}

# weapon types (extract notes/research_weapon_variants.json); factions limited to the shipped ones
_fac_ids = {f['id'] for f in factions}
weapons = {k: [clean({**{x: y for x, y in w.items() if x not in ('factions', 'overrideGivenTo', 'id', 'kind')},
                      'factions': [f for f in w['factions'] if f in _fac_ids],
                      'givenTo': [f for f in w.get('overrideGivenTo', []) if f in _fac_ids]})
               for w in weapons_x[k]] for k in ('missile', 'fixed', 'fighter')}

# trading (extract tools/build_trade.py): prices before the trader's cut; the app applies the cut constants
trade_x = load('trade')
trade = {'cut': {k: trade_x['cut'][k] for k in ('base', 'spread', 'per', 'scale', 'xenoWeight')},
         'res': [clean({'id': r['id'], 'best': r.get('bestSell'), 'cheap': r.get('bestBuy')}) for r in trade_x['resources']],
         'traders': [clean({'id': t['id'], 'cur': t['currency'],
                            'where': [{'k': w['kind'], 'r': w['ref']} for w in t['where']],
                            'res': {rid: [round(x['unit'], 5), x['pref'], x['typicalUnits']] for rid, x in t['resources'].items()},
                            'stock': [[s['id'], s['unit']] + ([s['addedBy']] if s['addedBy'] else []) for s in t['stock']],
                            'buys': [[b['id'], b['price']] for b in t.get('buys', [])]}) for t in trade_x['traders']]}

# ---------------------------------------------------------------- guards: cross references

ids = {'tech': {t['id'] for t in techs}, 'module': {m['id'] for m in modules}, 'item': {i['id'] for i in items},
       'mission': {m['id'] for m in missions}, 'anomaly': {a['id'] for a in anomalies}, 'conversation': {c['id'] for c in convos},
       'discovery': {d['id'] for d in discoveries}, 'faction': {f['id'] for f in factions}, 'region': {r['id'] for r in regions},
       'ship': {d['id'] for d in designs}}


def need(kind, i, what):
    if i and i not in ids[kind]:
        errors.append(f'{what}: unknown {kind} {i}')


for k, rows in weapons.items():
    for w in rows:
        need('tech', w.get('tech'), f"weapon {k}:{w['type']}")
        need('tech', w.get('overrideTech'), f"weapon {k}:{w['type']}")
for t in techs:
    need('tech', t.get('parent'), f"tech {t['id']}")
    for m in t.get('unlocks', []):
        need('module', m, f"tech {t['id']}")
for m in modules:
    need('tech', m.get('tech'), f"module {m['id']}")
for d in designs:
    for c in d['cells']:
        need('module', c[0], f"design {d['id']}")
for row_kind, rows, fields in (('item', items, ('given', 'drop', 'trade', 'taken')), ('tech', techs, ('given', 'unhid')),
                               ('discovery', discoveries, ('given',))):
    for r in rows:
        for f in fields:
            for s in r.get(f, []):
                if s.get('k') in ids:
                    need(s['k'], s.get('r'), f"{row_kind} {r['id']} source")
for t in trade['traders']:
    need('faction', t['id'], 'trader')
    for w in t['where']:
        need(w['k'], w['r'], f"trader {t['id']}")
    for s in t.get('stock', []) + t.get('buys', []):
        need('item', s[0], f"trader {t['id']}")
    for s in t.get('stock', []):
        if len(s) > 2:
            need('mission', s[2], f"trader {t['id']} stock")
for a in artifacts:
    need('region', a['region'], f"artifact {a['id']}")
    need('anomaly', a.get('anomaly'), f"artifact {a['id']}")
for r in regions:
    for e in r.get('items', []):
        need('anomaly', e.get('anomaly'), f"region {r['id']}")

# ---------------------------------------------------------------- search index


def text_of(row, *fields):
    parts = []
    for f in fields:
        v = row.get(f)
        if isinstance(v, str):
            parts.append(v)
    return parts


search = []
for kind, rows, fields in (('tech', techs, ('name', 'desc')), ('module', modules, ('name', 'desc', 'type', 'cat')),
                           ('item', items, ('name', 'desc', 'ana')), ('ship', designs, ('name',)),
                           ('mission', missions, ('name', 'desc')), ('anomaly', anomalies, ('name',)),
                           ('discovery', discoveries, ('name', 'desc')), ('faction', factions, ('name',)),
                           ('region', regions, ('desc',)), ('artifact', artifacts, ('name', 'prefab'))):
    for r in rows:
        parts = [r['id']] + text_of(r, *fields)
        parts += [l[2] for l in r.get('log', [])]
        parts += [n.get('x', '') + ' ' + n.get('h', '') for n in r.get('dlg', [])]
        parts += [a['name'] for a in r.get('actors', [])]
        search.append([kind, r['id'], ' • '.join(p for p in parts if p).lower()])
for c in convos:
    search.append(['convo', c['id'], ' • '.join([c['id'], c.get('actor', '')] + [n.get('x', '') for n in c.get('dlg', [])]).lower()])

# ---------------------------------------------------------------- UI (game survey) + fonts

# Game skin -> data/ui.css (SPEC 5). Unity tints a white sliced sprite with Image.color at draw time; CSS cannot,
# so each used panel is pre-tinted (per-pixel multiply, no filtering) into ../_starcom_extract/assets/ui_tinted/
# and shipped lossless. Border width = slice px * referencePPU / sprite ppu (Image.pixelsPerUnit, 06_ui.md) * SCALE.
from PIL import Image  # noqa: E402

ui = {}
SCALE = 0.5  # 1080p reference canvas -> phone CSS px
TINT_DIR = os.path.join(X, 'assets', 'ui_tinted')
survey_path = os.path.join(X, 'data', 'ui', 'ui_survey.json')
survey = json.load(open(survey_path, encoding='utf-8')) if os.path.exists(survey_path) else None
if not survey:
    errors.append('UI survey missing: ../_starcom_extract/data/ui/ui_survey.json (SPEC 5)')
    survey = {'panels': {}, 'fonts': {'files': []}, 'palette': {'uiColors': {}}, 'skills': [], 'techBranchColors': []}


def rgba(hexs):
    h = hexs.lstrip('#')
    h = h + 'ff' if len(h) == 6 else h
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4, 6))


def tinted(sprite_rel, color, name):
    src = os.path.join(X, sprite_rel)
    if not os.path.exists(src):
        errors.append(f'UI sprite missing {sprite_rel}')
        return None
    os.makedirs(TINT_DIR, exist_ok=True)
    out = os.path.join(TINT_DIR, f'{name}.png')
    im = Image.open(src).convert('RGBA')
    c = rgba(color or '#ffffffff')
    bands = [b.point(lambda v, k=k: round(v * k / 255)) for b, k in zip(im.split(), c)]
    Image.merge('RGBA', bands).save(out)
    u = sh.ver(sh.ship(os.path.relpath(out, X), 'ui', name=name))
    if u:
        shipped.append(u)
    return u


css = []
fonts = {}
for f in survey['fonts'].get('files', []):
    base = os.path.basename(f).split(' @')[0]
    if base.split('-')[0] in ('Armata', 'Exo2', 'LiberationSans'):  # sans faces only (A-sans-serif)
        u = sh.ver(sh.copy(f, 'fonts', name=base + '.ttf'))
        if u:
            shipped.append(u)
            fonts[base] = u
FONT_FACES = {'Armata-Regular': ('SC Body', 400), 'Exo2-Medium': ('SC Head', 500), 'Exo2-Light': ('SC Head', 300),
              'Exo2-Regular': ('SC Head', 400), 'LiberationSans': ('SC Small', 400)}
for base, (fam, w) in FONT_FACES.items():
    if base in fonts:
        css.append(f'@font-face{{font-family:"{fam}";src:url("../{fonts[base]}") format("truetype");font-weight:{w};font-display:swap}}')
    else:
        errors.append(f'game font missing: {base}')
pal = survey['palette'].get('uiColors', {})
P = survey['panels']
css.append(':root{' + ''.join(f'--{k}:{v};' for k, v in {
    'text': pal.get('defaultTextColor', '#c4fffc'), 'dim': pal.get('inactiveTextColor', '#90aba9'),
    'accent-2': pal.get('actionTextColor', '#ffd8a2'), 'bad': pal.get('errorTextColor', '#ff7274'),
    'good': pal.get('sufficientResourceColor', '#51ffdd'), 'accent': '#b6ffff',
    'trade-good': pal.get('tradeSurplusColor', '#fdea7e'), 'trade-bad': pal.get('tradeDeficitColor', '#fd7e6f'),
    'panel': (P.get('station_window_body') or {}).get('color', '#101818e2')}.items()) + '}')

# app element -> survey panel (06_ui.md: which game screen each one mirrors)
SKIN = [('.panel,.treebox', 'inner_panel'), ('.kv', 'inset_box'), ('#section,#q,#filters select,.skillpick select', 'input_field'),
        ('.back', 'button'), ('.ov-h', 'window_header'), ('.d-pc', 'dialogue_response'), ('.d-hint', 'hint_box'),
        ('a.lr', 'resource_row'), ('.d-npc', 'inset_box'), ('.kv.mod', 'module_details')]
for sel, pname in SKIN:
    p = P.get(pname)
    if not p or not p.get('sprite'):
        errors.append(f'skin panel {pname} missing from the UI survey')
        continue
    u = tinted(p.get('spriteFull') or p['sprite'], p.get('color'), pname)  # full = border-aligned (06_ui.md)
    if not u:
        continue
    l, b, r, t = p.get('border') or [0, 0, 0, 0]
    k = 120 / (p.get('ppu') or 100) * SCALE
    w = [max(1, round(v * k)) if v else 0 for v in (t, r, b, l)]
    if any((t, r, b, l)):
        css.append(f'{sel}{{border-style:solid;border-width:{"px ".join(map(str, w))}px;'
                   f'border-image:url("../{u}") {int(t)} {int(r)} {int(b)} {int(l)} fill / {"px ".join(map(str, w))}px stretch;background:none}}')
    else:
        css.append(f'{sel}{{background:url("../{u}") center/100% 100%}}')
    ui[pname] = {'img': u, 'border': p.get('border'), 'color': p.get('color'), 'src': p.get('src')}

# research branches: the node background is TechNodeBg tinted with the branch hexColor (UIResearchTechNode.cs:188-206)
branch_of = {}
tech_by = {t['id']: t for t in techs}
for t in techs:
    c, cur = None, t
    while cur and not c:
        c = cur.get('color')
        cur = tech_by.get(cur.get('parent'))
    if c:
        t['br'] = c
branch_colors = sorted({t['br'] for t in techs if t.get('br')})
tn = P.get('tech_node') or {}
for i, c in enumerate(branch_colors):
    u = tinted(tn.get('spriteFull') or tn.get('sprite', ''), c, f'tech_node_{i}') if tn.get('sprite') else None
    if u:
        l, b, r, t = tn.get('border') or [16, 16, 16, 16]
        wpx = max(1, round(16 * 120 / (tn.get('ppu') or 100) * SCALE))
        css.append(f'.tt.br{i}{{border-style:solid;border-width:{wpx}px;border-image:url("../{u}") {int(t)} {int(r)} {int(b)} {int(l)} fill / {wpx}px stretch}}')
for t in techs:
    if t.get('br'):
        t['br'] = branch_colors.index(t['br'])

skills = []
for s in survey.get('skills', []):
    u = sh.ver(sh.ship(s['icon'], 'icon', size=48)) if s.get('icon') else None
    if u:
        shipped.append(u)
    skills.append({'id': {20: 'XENOCULTURE', 30: 'TACTICS', 40: 'OBSERVATION', 50: 'ENGINEERING', 60: 'BIOMED', 70: 'ASTRO'}.get(s['skill']),
                   'name': s['name'], 'color': s.get('color'), 'icon': u})
ui['skills'] = skills
logo = sh.ver(sh.ship('assets/images/Sprite/Logo @1135.png', 'ui', name='logo', size=480))
if logo:
    shipped.append(logo)
    ui['logo'] = logo
os.makedirs(os.path.join(APP, 'data'), exist_ok=True)
with open(os.path.join(APP, 'data', 'ui.css'), 'w', encoding='utf-8', newline='\n') as f:
    f.write('/* generated by tools/build_data.py from ../_starcom_extract/data/ui/ui_survey.json; do not edit */\n' + '\n'.join(css) + '\n')

# ---------------------------------------------------------------- write

SC = {'meta': {'game': meta['game'], 'build': meta['steam_build'], 'stories': len(stories)}, 'techs': techs,
      'modules': modules, 'designs': designs, 'items': items, 'missions': missions, 'anomalies': anomalies, 'convos': convos,
      'discoveries': discoveries, 'factions': factions, 'regions': regions, 'artifacts': artifacts, 'stories': stories,
      'ref': ref, 'weapons': weapons, 'trade': trade, 'ui': ui, 'search': search}
sh.check(shipped)
body = json.dumps(SC, ensure_ascii=False, separators=(',', ':'))
if len(body) > BUDGET:
    errors.append(f'data.js {len(body)} bytes over budget {BUDGET}')
os.makedirs(os.path.join(APP, 'data'), exist_ok=True)
with open(os.path.join(APP, 'data', 'data.js'), 'w', encoding='utf-8', newline='\n') as f:
    f.write('window.SC=' + body + ';\n')
sh.write_provenance()

# installable app: icon from the game's own art (first faction portrait of Starcom, or the first module icon)
man = {'name': 'Starcom Codex', 'short_name': 'Starcom Codex', 'start_url': './', 'scope': './', 'display': 'standalone',
       'background_color': '#05080c', 'theme_color': '#05080c'}
icon_src = os.path.join(X, 'assets', 'images', 'Sprite', 'BRIDGE_6 @2397.png')
if os.path.exists(icon_src):
    pwa.write_install(APP, icon_src, man, pixel=0, field=(5, 8, 12))
else:
    errors.append(f'app icon source missing: {icon_src}')

pre = sorted(set(u for u in shipped if '/img/' not in u and not re.search(r'assets/(anom|face|item|bp)/', u)))
pre.append(sh.ver('data/ui.css'))
pre.append(sh.ver('data/data.js') if os.path.exists(os.path.join(APP, 'data', 'data.js')) else 'data/data.js')
for root, _, files in os.walk(os.path.join(APP, 'assets', 'app')):
    pre += [sh.ver(os.path.relpath(os.path.join(root, f), APP).replace('\\', '/')) for f in files]
lv = hashlib.md5('\n'.join(pre).encode()).hexdigest()[:8]
with open(os.path.join(APP, 'precache-list.json'), 'w', encoding='utf-8', newline='\n') as f:
    json.dump({'v': lv, 'urls': pre}, f, indent=0)

stamp = subprocess.run([sys.executable, os.path.join(WS, 'tools', 'app', 'stamp_cache.py'), APP])
if stamp.returncode:
    errors.append('stamp_cache failed')

print(f'data.js {len(body):,} bytes; techs {len(techs)} modules {len(modules)} items {len(items)} ships {len(designs)} '
      f'missions {len(missions)} anomalies {len(anomalies)} convos {len(convos)} discoveries {len(discoveries)} '
      f'factions {len(factions)} regions {len(regions)} artifacts {len(artifacts)}; shipped {len(shipped)} files')
for e in errors:
    print('ERROR', e)
sys.exit(1 if (STRICT and errors) else 0)
