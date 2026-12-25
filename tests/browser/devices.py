# Every screen at the sizes of real devices, against a running server. Looks for anything cut off, overlapping or too small to tap.
# Sizes are what the page gets, after the browser's own bars. Run: python3 tests/browser/devices.py [folder for pictures]
import json, os, subprocess, sys
from phones import *
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = sys.argv[1] if len(sys.argv) > 1 else None
subprocess.run(['node', os.path.join(HERE, 'moments.mjs'), '/tmp/moments.json'], check=True); M = json.load(open('/tmp/moments.json'))
DEVICES = [('Galaxy Tab S9', 1280, 690), ('Galaxy Tab S9 upright', 800, 1170), ('Galaxy Tab S9 Ultra', 1480, 810), ('Galaxy Tab A9', 1005, 500), ('Galaxy Tab A9 upright', 600, 905), ('Tab split in two', 640, 690), ('Galaxy Z Fold open', 690, 720), ('Galaxy Z Fold closed', 344, 740),
  ('Galaxy S24', 360, 640), ('Galaxy S24 sideways', 780, 290), ('iPad', 820, 1080), ('iPad sideways', 1180, 720), ('iPhone SE', 375, 553), ('iPhone SE sideways', 667, 331), ('iPhone 16 Pro Max', 440, 750), ('Laptop', 1440, 780)]
CHECK = """() => { const bad = [], q = s => [...document.querySelectorAll('#stage ' + s)].filter(e => e.getClientRects().length), box = e => e.getBoundingClientRect(), W = innerWidth, H = innerHeight, name = e => (e.dataset.a || e.id || e.className).toString().trim();
  const hits = (a, b, slack = 2) => { const x = Math.min(a.right, b.right) - Math.max(a.left, b.left), y = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top); return x > slack && y > slack; };
  const vis = q('.who, .t, .act, #gear, .rnd, .count, button').filter(e => !e.closest('#sheet') || !document.querySelector('#sheet').hidden); for (const e of vis) { const r = box(e); if (r.left < -1.5 || r.top < -1.5 || r.right > W + 1.5 || r.bottom > H + 1.5) bad.push('off screen: ' + name(e)); }
  if (document.querySelector('#sheet').hidden) { const g = { ring: q('#ring .t'), hand: q('#hand .t'), left: q('#left .t, #left .nm, #left .pt, #left .wind'), right: q('#right .t, #right .nm, #right .pt, #right .wind'), top: q('#top .t, #top .nm'), mine: q('#mine .t, #mine .nm, #mine .pt'), mid: q('#mid .rnd, #mid .count, #mid .rose') }, k = Object.keys(g);
    const cast = q('.cast > div'), front = { act: q('.act, .opt'), take: q('.take'), hand: q('#hand .t'), left: q('#left .t, #left .who'), right: q('#right .t, #right .who'), top: q('#top .t, #top .nm'), mine: q('#mine > *'), gear: q('#gear') }; for (const [n, l] of Object.entries(front)) if (cast.some(a => l.some(b => hits(box(a), box(b))))) bad.push('the thrown tile meets ' + n);
    for (let i = 0; i < k.length; i++) for (let j = i + 1; j < k.length; j++) { if (g[k[i]].some(a => g[k[j]].some(b => hits(box(a), box(b))))) bad.push(k[i] + ' overlaps ' + k[j]); } }
  const small = q('.act, #gear, .slot, .go').map(e => [name(e), Math.min(box(e).width, box(e).height)]).filter(([n, s]) => s < (n.startsWith('slot') ? 30 : 36)); if (small.length) bad.push('small to tap: ' + small[0].map(x => typeof x === 'number' ? Math.round(x) : x).join(' '));
  const L = __t.L; return { bad: [...new Set(bad)], hand: Math.round(L.hw), discards: Math.round(L.dw), text: +(14 * L.u).toFixed(1) }; }"""
PAGE = """() => { const bad = [], W = innerWidth; if (document.documentElement.scrollWidth > W + 1) bad.push('scrolls sideways'); for (const e of document.querySelectorAll('main:not([hidden]) button, main:not([hidden]) h1, #over:not([hidden]) button')) { if (!e.getClientRects().length) continue; const r = e.getBoundingClientRect(); if (r.left < -1 || r.right > W + 1) bad.push('cut off: ' + (e.dataset.a || e.tagName)); if (e.tagName === 'BUTTON' && r.height < 33) bad.push('small: ' + (e.dataset.a || e.className)); if (e.scrollWidth > e.clientWidth + 2 && e.tagName === 'BUTTON') bad.push('text cut: ' + e.textContent.slice(0, 12)); } return bad; }"""
# the same table with someone on a break, someone who dropped, and the end of a match in which people came and went
EXTRA = {'rest': "m.seats[0].rest = 'self'; m.seats[2].rest = 'host'; m.seats[2].lost = true; m.v.q += 1; return m", 'lost': "m.paused = true; m.seats[1].lost = true; m.seats[1].here = false; m.v.q += 2; return m",
  'people': "m.phase = 'end'; m.v.phase = 'end'; m.v.q += 3; m.results = [{ n: 0, name: '阿何', pts: 152, stayed: true, seat: 0, place: 1 }, { n: 1, name: '芳姨', pts: -64, stayed: true, seat: 1, place: 2 }, { n: 2, name: '樂樂樂樂樂樂樂樂樂樂樂樂', pts: 1280, stayed: false, seat: null, place: 3 }, { n: 3, name: '波叔', pts: -8, stayed: false, seat: null, place: null }]; return m"}
for by in (1, 2, 3): # a crowded table, late in the hand, with every kind of claim on offer
    EXTRA[f'from{by}'] = "m.v.phase = 'claim'; m.v.turn = %d; m.v.q += %d; const l = m.v.thrown, id = l.at(-1).id; l.at(-1).by = %d; m.v.fresh = id; m.v.drawn = null; const h = m.v.seats[0].hand; if (h.length %% 3 === 2) h.pop(); m.v.claimed = { id, from: %d, kind: 'throw' }; m.v.ask = { win: true, pong: true, kong: true, chow: [[Math.floor(h[0] / 4), Math.floor(h[1] / 4)]] }; return m" % (by, 9 + by, by, by)
fails = 0
with sync_playwright() as p:
    ph = Phones(p, 393, 660); ph.make_family()
    for name, w, h in DEVICES:
        for lang in ('zh', 'en'):
            ph.lang = lang; pg = ph.new('芳姨', viewport={'width': w, 'height': h}, device_scale_factor=1, has_touch=name != 'Laptop', is_mobile=name != 'Laptop'); pg.wait_for_timeout(250); bad = [('home', b) for b in pg.evaluate(PAGE)]; shot = lambda s: OUT and lang == 'zh' and pg.screenshot(path=f'{OUT}/{name.replace(" ", "-")}-{s}.png'); shot('home')
            pg.click('[data-a=settings]'); pg.wait_for_selector('.bar'); bad += [('settings', b) for b in pg.evaluate(PAGE)]; shot('settings'); pg.click('[data-a=close]'); pg.click('[data-a=open]'); pg.wait_for_selector('.lob'); pg.wait_for_timeout(100); bad += [('waiting room', b) for b in pg.evaluate(PAGE)]; shot('lobby'); info = None
            for k in ('turn', 'chow', 'win', 'bao'):
                pg.evaluate('m => __t.heard(m)', M[k]); pg.wait_for_timeout(2500 if k == 'turn' else 1900 if k in ('win', 'bao') else 350); r = pg.evaluate(CHECK); info = info or r; bad += [(k, b) for b in r['bad']]; shot(k)
            for k, v in EXTRA.items(): pg.evaluate('([m, f]) => __t.heard(new Function("m", f)(JSON.parse(JSON.stringify(m))))', [M['turn'], v]); pg.wait_for_timeout(2700 if k == 'rest' else 250); bad += [(k, b) for b in pg.evaluate(CHECK)['bad']]; shot(k)
            pg.evaluate('m => __t.heard(m)', M['turn']); pg.wait_for_timeout(100)
            pg.evaluate("() => document.querySelector('#gear').click()"); pg.wait_for_timeout(100); bad += [('menu', b) for b in pg.evaluate(CHECK)['bad']]; shot('menu'); pg.evaluate("() => __t.heard({ k: 'pick', lost: [{ seat: 1, name: '芳姨' }], free: [{ seat: 0, bot: 1, wind: 0, score: 1984 }, { seat: 2, bot: 2, wind: 2, score: 2096 }, { seat: 3, bot: 3, wind: 3, score: 1920 }] })"); pg.wait_for_timeout(150); bad += [('choose a seat', b) for b in pg.evaluate(PAGE)]; shot('pick'); pg.context.close(); ph.pages.pop(); fails += len(bad)
            if lang == 'zh' or bad: print(f"{name:24}{w}x{h}  {lang}  hand tile {info['hand']}, discard {info['discards']}, text {info['text']} px", '| ' + '; '.join(f'{a}: {b}' for a, b in bad) if bad else '| fine', flush=True)
    print('errors', ph.errs)
sys.exit(1 if fails or ph.errs else 0)
