# The pages of 賽後檢討 with real reviews of sample matches, on every kind of screen, upright and at the table. Needs npm run dev.
# Run: python3 tests/browser/reviewpages.py [folder for pictures] [a word in the screen's name, or ""] [1/2 or 2/2]
import json, subprocess, sys
sys.argv = sys.argv[:1] + (sys.argv[1:] + ['', ''])[:max(2, len(sys.argv) - 1)]; PART = sys.argv.pop() if len(sys.argv) > 3 else None
import boardpages as B
from phones import *
OUT = sys.argv[1] or None; ONLY = sys.argv[2]; DEVICES = B.DEVICES
if PART: part, of = map(int, PART.split('/')); DEVICES = DEVICES[part - 1::of]
FIX = json.loads(subprocess.run(['node', os.path.join(B.ROOT, 'tests/reviewed.mjs')], capture_output=True, text=True, check=True).stdout); M = 'match0000395'
# more of what these pages must do: parts that stand side by side do not touch, names are cut only where that is meant, tiles stay on the page
MORE = r"""(at) => { const root = at || '#over .bd', bad = [], el = document.querySelector(root); if (!el) return []; const W = innerWidth, H = innerHeight, seen = e => e.getClientRects().length, box = e => e.getBoundingClientRect(), hit = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
  for (const r of el.querySelectorAll('.mv1 .hd, .mv1 .md, .mv1 .pr, .mv1 .ft, .mv2, .mv2 .l1, .wn .wh, .ac, .cn, .cn>div, .wt1, .wy, .ways, .tp, .ct, .t1, .cs, .pp, .pp button, .hd1, .ot, .box, .bts, .two3, .ls li, .row1, .slim, .four4, .four4 li, .sd2, .st, .rv4, .tt, .hs')) { const k = [...r.children].filter(seen); for (let i = 1; i < k.length; i++) if (hit(box(k[i]), box(k[i - 1]))) bad.push(`meets its neighbour in ${r.className}: ${k[i].textContent.slice(0, 14)}`); }
  for (const e of el.querySelectorAll('.t, .lb, .nm3, .mk, .tk span, .lk span')) { if (!seen(e)) continue; const r = box(e); if (r.left < -1 || r.right > W + 1) bad.push('off the side: ' + (e.className || e.textContent)); if (e.matches('.t') && r.width < 8.5) bad.push(`a tile only ${r.width.toFixed(1)} px wide`); }
  const l = [...el.querySelectorAll('.nm3')].map(box).sort((a, b) => a.top - b.top); if (!at) for (let i = 1; i < l.length; i++) if (l[i].top < l[i - 1].bottom - 5) bad.push('two names at the end of the lines are on top of each other');
  if (el.matches('.rp, .endw')) for (const e of el.querySelectorAll('.t, button, .cap, .lf, .nm4, .rvc, .rvc *, .after')) if (seen(e)) { const r = box(e), q = e.closest('.hs') || e.closest('.sl') ? null : r; if (q && (q.top < -2 || q.bottom > H + 3)) { bad.push('off the screen: ' + (e.className || e.textContent).slice(0, 20)); break; } }
  const c = el.querySelector('.rvc'); if (c && (c.scrollHeight > c.clientHeight + 1 || c.scrollWidth > c.clientWidth + 1)) bad.push('the card is too full'); const n = c?.querySelector('.nt1'); if (n && n.scrollHeight > n.clientHeight + 2) bad.push('the lesson on the card is cut off');
  const f = el.querySelector('.fld'); if (f) { if (f.scrollHeight > f.clientHeight + 1) bad.push(`the replay needs ${f.scrollHeight - f.clientHeight} px more`); const p = [...f.querySelectorAll('.st, .rv4')]; for (let i = 0; i < p.length; i++) for (let j = 0; j < i; j++) if (hit(box(p[i]), box(p[j]))) bad.push(`${p[i].className} on top of ${p[j].className}`); for (const e of f.querySelectorAll('.t')) { const a = box(e), b = box(e.closest('.st, .rv4')); if (a.right > b.right + 3 || a.left < b.left - 3) { bad.push('tiles run out of their place: ' + e.closest('.st, .rv4').className); break; } } }
  return [...new Set(bad)]; }"""
CSS = "#over .rp, #sheet .rp"
def serve(pg, fix):
    def answer(r):
        what = r.request.url.split('/api/family/')[1]; a, _, b = what.partition('/')
        if r.request.method == 'POST': return r.fulfill(status=400, content_type='application/json', body='{}')
        d = fix.get(a); d = d.get(b) if d and b else d; r.fulfill(status=200 if d else 404, content_type='application/json', body=json.dumps(d or {}))
    pg.route('**/api/family/**', answer)
def named(fix, names): # the same matches with other names
    t = json.dumps(fix, ensure_ascii=False)
    for a, b in names.items(): t = t.replace(f'"{a}"', f'"{b}"')
    return json.loads(t)
LONG = named(FIX, {'芳姨': 'Christopher W', '波叔': '樂樂樂樂樂樂樂樂樂樂樂樂', '阿傑': '歐陽先生'}); LONG['board']['matches'][0]['id'] = 'long00000001'; LONG['game'] = {'long00000001': {**LONG['game'][M], 'id': 'long00000001'}}
def tour(pg, look, at, go, first):
    # at: '#over' upright, '#sheet' at the table. first: opens the review of the sample match
    q = lambda s: f'{at} {s}'; first(); pg.wait_for_selector(q('.ls')); pg.evaluate('document.fonts.ready'); look('me'); go(q('[data-b="who:all"]')); pg.wait_for_selector(q('.cp')); look('table'); go(q('[data-b="who:one"]')); go(q('[data-b="who:3"]')); look('off'); go(q('[data-b="who:2"]')); go(q('.mv1')); pg.wait_for_selector(q('.sc')); look('move'); go(q('.bts .go')); pg.wait_for_selector(q('.rp')); look('replay', q('.rp')); go(q('.ky')); look('replay-key', q('.rp'))
    pg.evaluate("s => { const e = document.querySelector(s); e.value = e.max; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }", q('[data-play]')); look('replay-end', q('.rp')); pg.go_back(); pg.wait_for_selector(q('.sc')); pg.go_back(); pg.wait_for_selector(q('.ls'))
def main():
    fails = 0; errs = []
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'), args=['--no-sandbox']); T = json.loads(open(B.MOMENTS).read())
        for name, w, h in DEVICES:
            if ONLY.lower() not in name.lower(): continue
            for lang in ('zh', 'en'):
                def fresh(w, h, fix):
                    c = b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=2, has_touch=True, is_mobile=w < 1300); pg = c.new_page(); pg.on('pageerror', lambda e: errs.append(str(e))); pg.add_init_script(f"localStorage.setItem('hjw-lang','{lang}')"); serve(pg, fix); pg.goto(URL + '/?test=1#f.abcdefghij12'); pg.wait_for_selector('#king b'); return pg
                bad = []; pre = ''
                def look(k, root=None):
                    pg.wait_for_timeout(70); r = root or ('#over .bd' if not pre else '#sheet .bd'); bad.extend((pre + k, x) for x in pg.evaluate(MORE, None if r == '#over .bd' else r) + ([] if '.rp' in r else pg.evaluate(B.CHECK, None if r == '#over .bd' else r))); OUT and pg.screenshot(path=f"{OUT}/{name.replace(' ', '-')}-{lang}-{pre}{k}.png")
                pg = fresh(w, h, FIX); pg.click('[data-member="1"]'); pg.click('#king'); pg.wait_for_selector('#over .rank')
                tour(pg, look, '#over', pg.click, lambda: (pg.click(f'[data-b="game:{M}"]'), pg.wait_for_selector('.hands'), pg.click(f'[data-b="review:{M}."]')))
                pg.click('#over [data-b="who:0"]'); pg.click('#over [data-b="habits:1"]'); pg.wait_for_selector('.hb1'); look('habits'); pg.go_back(); pg.wait_for_selector('.ls'); pg.click('#over [data-b="who:1"]'); pg.click('#over [data-b="habits:2"]'); pg.wait_for_selector('.lock'); look('habits-few'); pg.context.close()
                # very long names and a match of four rounds
                pg = fresh(w, h, LONG); pg.click('[data-member="2"]'); pg.click('#king'); pg.wait_for_selector('#over .rank'); pg.click('[data-b="game:long00000001"]'); pg.wait_for_selector('.hands'); pg.click('[data-b="review:long00000001."]'); pg.wait_for_selector('.ls'); pg.evaluate('document.fonts.ready'); look('long-me'); pg.click('#over [data-b="who:all"]'); look('long-table'); pg.click('#over .mv2'); pg.wait_for_selector('.sc'); look('long-move'); pg.click('.bts .go'); pg.wait_for_selector('.rp'); look('long-replay', '#over .rp'); pg.context.close()
                # at the table: the card beside the final scores, and the same pages drawn sideways
                pre = 't-'; w1, h1 = max(w, h), min(w, h); hear = lambda js: pg.evaluate('([m, f]) => __t.heard(new Function("m", f)(m))', [json.loads(json.dumps(T['turn'])), js])
                END = "m.phase = 'end'; m.rec = true; m.v.phase = 'end'; m.v.scores = [1880, 2320, 1920, 1880]; m.results = m.seats.map((s, i) => ({ n: i, name: s.name, pts: m.v.scores[i] - 2000, played: 6, stayed: true, seat: i, place: [3, 1, 2, 3][i] })); "
                pg = fresh(w1, h1, FIX); pg.click('[data-member="1"]'); hear(END + f"m.last = {{ id: '{M}', counts: true }}; return m"); pg.wait_for_selector('.rvc .cs'); pg.wait_for_selector('.after.slim'); look('end', '.endw'); hear(END + f"m.v.q += 9; m.last = {{ id: 'match0000401', counts: false }}; return m"); pg.wait_for_selector('.nc'); pg.wait_for_selector('.rvc .cs'); look('end-stopped', '.endw')
                hear(END + f"m.v.q += 19; m.last = {{ id: '{M}', counts: true }}; return m"); pg.wait_for_selector('.after.slim'); tour(pg, look, '#sheet', pg.click, lambda: pg.click('.rvc')); pg.click('#sheet [data-b="who:0"]'); pg.click('#sheet [data-b="habits:1"]'); pg.wait_for_selector('#sheet .hb1'); look('habits'); pg.context.close()
                pg = fresh(w1, h1, LONG); pg.click('[data-member="3"]'); hear(END + f"m.seats.forEach((s, i) => {{ s.name = ['Christopher W', '歐陽先生', '樂樂樂樂樂樂樂樂樂樂樂樂', '阿何'][i]; }}); m.results.forEach((r, i) => {{ r.name = m.seats[i].name; }}); m.last = {{ id: 'long00000001', counts: true }}; return m"); pg.wait_for_selector('.rvc'); pg.wait_for_selector('.after.slim'); look('end-long', '.endw'); pg.click('.rvc'); pg.wait_for_selector('#sheet .cp'); look('long-table'); pg.click('#sheet .bts .go'); pg.wait_for_selector('#sheet .rp'); pg.click('#sheet .ky'); look('long-replay', '#sheet .rp'); pg.context.close()
                fails += bool(bad); print(f'{name:22} {w}x{h} {lang} |', 'fine' if not bad else '\n      ' + '\n      '.join(f'{k}: {x}' for k, x in bad[:24]), flush=True)
        print('errors', errs); b.close()
    return 1 if fails or errs else 0
if __name__ == '__main__': sys.exit(main())
