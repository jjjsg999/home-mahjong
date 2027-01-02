# 記帳簿 on every kind of screen, in both languages: nothing off the side, cut off, too small to tap or on top of something else.
# The server is played by this file. Needs npm run dev. Run: python3 tests/browser/ledgerpages.py [folder for pictures] [a word in the screen's name, or ""]
import json, os, subprocess, sys
from playwright.sync_api import sync_playwright
from boardpages import DEVICES, URL
OUT = sys.argv[1] if len(sys.argv) > 1 else None; ONLY = sys.argv[2] if len(sys.argv) > 2 else ''
NAMES = [{'id': i + 1, 'name': n} for i, n in enumerate(['芳姨', '阿傑', '波叔波叔波叔波叔波叔', 'Alexandrina', '阿何', '表姐'])]
JS = "import { base } from './public/ledger/tables.js'; console.log(JSON.stringify(['我們家', '外婆家的老規矩老規矩老規', 'Poker night!'].map((name, i) => ({ ...base('half'), id: 'tablefix0' + i, name }))))"
TABLES = json.loads(subprocess.run(['node', '--input-type=module', '-e', JS], cwd=os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'), capture_output=True, text=True, check=True).stdout) # saved by the group
CHECK = r"""() => { const bad = [], W = innerWidth, H = innerHeight, see = e => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width && r.height && s.visibility !== 'hidden'; }, pen = document.querySelector('.pen.open'), root = document.querySelector('#dice') ?? (pen && getComputedStyle(pen).position === 'fixed' ? pen : document.querySelector('#page'));
  if (document.documentElement.scrollWidth > W) bad.push('the page is wider than the screen');
  for (const e of root.querySelectorAll('button, h1, h2, h3, p, b, strong, li, th, td, em, small, input, select, label, .seal')) { if (!see(e) || e.closest('.veil') || e.matches('h1.zh')) continue; const r = e.getBoundingClientRect(), t = (e.textContent || e.tagName).trim().slice(0, 18);
    if (r.left < -1 || r.right > W + 1) bad.push('off the side: ' + t); if (e.tagName === 'BUTTON' && (r.height < 36 || r.width < 36)) bad.push(`small to tap (${Math.round(r.width)} x ${Math.round(r.height)}): ` + t); if (getComputedStyle(e).display !== 'inline' && getComputedStyle(e).textOverflow !== 'ellipsis' && e.scrollWidth > e.clientWidth + 2) bad.push('cut off: ' + t); if (parseFloat(getComputedStyle(e).fontSize) < 11.5) bad.push('small words: ' + t); }
  // numbers must stay inside their own column
  for (const e of root.querySelectorAll('.head strong, .ln > span, .sumup strong')) { const c = (e.matches('strong') ? e.parentElement : e).getBoundingClientRect(), g = document.createRange(); g.selectNodeContents(e); const r = g.getBoundingClientRect(); if (r.width && (r.left < c.left - 1 || r.right > c.right + 1)) bad.push('out of its column: ' + e.textContent); }
  const b = [...root.querySelectorAll('button')].filter(e => see(e) && !e.closest('.veil') && !e.closest('.do, .foot, .stops')); const seen = e => { const r = e.getBoundingClientRect(), c = e.closest('.lines, .pen')?.getBoundingClientRect() ?? { left: 0, top: -1e5, right: W, bottom: 1e5 }; return { left: Math.max(r.left, c.left), right: Math.min(r.right, c.right), top: Math.max(r.top, c.top), bottom: Math.min(r.bottom, c.bottom) }; };
  for (let i = 0; i < b.length; i++) for (let j = i + 1; j < b.length; j++) { const p = seen(b[i]), q = seen(b[j]), x = Math.min(p.right, q.right) - Math.max(p.left, q.left), y = Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top); if (x > 1.5 && y > 1.5) bad.push('on top of each other: ' + b[i].textContent + ' / ' + b[j].textContent); }
  const dice = [...document.querySelectorAll('#dice .die')].map(e => e.getBoundingClientRect()), bw = document.querySelector('#dice .bowl')?.getBoundingClientRect(); if (bw) { if (bw.top < 0 || bw.bottom > H || bw.left < 0 || bw.right > W) bad.push('the bowl is not all on the screen'); const mid = r => [(r.left + r.right) / 2, (r.top + r.bottom) / 2], [x, y] = mid(bw); for (const r of dice) { const [a, b] = mid(r); if (Math.hypot(a - x, b - y) + r.width / 2 > bw.width * .42) bad.push('a die outside the bowl'); } dice.forEach((r, i) => dice.slice(i + 1).forEach(q => { const [a, b] = mid(r), [c, d] = mid(q); if (Math.hypot(a - c, b - d) < bw.width * .2) bad.push('two dice on top of each other'); })); }
  const m = [...document.querySelectorAll('#dice .main, .pen.open .main, .setup .main, .who button')].filter(see); if (m.length && !m.some(e => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= H + 1; })) bad.push('the main button is not on the screen'); return [...new Set(bad)]; }"""
def main():
    fails = 0
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'), args=['--no-sandbox']); errs = []
        for name, w, h in DEVICES:
            if ONLY.lower() not in name.lower(): continue
            for lang in ('zh', 'en'):
                bad, box = [], {}; c = b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=2, has_touch=True, is_mobile=w < 1300, service_workers='block'); pg = c.new_page(); pg.set_default_timeout(8000); pg.on('pageerror', lambda e: errs.append(str(e))); pg.add_init_script(f"localStorage.getItem('hjl-lang') || localStorage.setItem('hjl-lang', '{lang}')")
                def api(r):
                    u = r.request.url.split('/api/ledger')[1].strip('/')
                    if r.request.method == 'PUT': box[u] = json.loads(r.request.post_data); return r.fulfill(json=box[u])
                    return r.fulfill(json=box[u]) if u else r.fulfill(json={'names': NAMES, 'games': [], 'tables': TABLES})
                pg.route('**/api/ledger**', api); pg.goto(f'{URL}/ledger/?test=1#g.abcdefghij12'); pg.wait_for_selector('.cover'); pg.evaluate('document.fonts.ready')
                def look(k): pg.wait_for_timeout(60); bad.extend((k, x) for x in pg.evaluate(CHECK)); OUT and pg.screenshot(path=f"{OUT}/{name.replace(' ', '-')}-{lang}-{k}.png")
                tap = lambda a, v=None: pg.click(f'[data-a="{a}"]' + ('' if v is None else f'[data-v="{v}"]'))
                look('home'); tap('dice'); pg.wait_for_selector('.sum strong'); look('dice'); [(pg.click('#dice .main'), pg.wait_for_function("!document.querySelector('.going')"), look(f'dice{i}')) for i in range(3)]; pg.click('#dice .back'); pg.wait_for_selector('#dice', state='detached'); tap('new'); look('setup'); [tap('seat', f'm{i}') for i in (1, 2, 3, 4)]; tap('cap', 13); tap('stop', 1); look('setup-eighth'); pg.fill('[name=rate]', '12.5'); pg.locator('.tabs').scroll_into_view_if_needed(); look('setup-full'); tap('tune'); pg.wait_for_selector('.tuning'); look('tune'); tap('emin', 0); tap('curve', 'full'); tap('split', 1); pg.locator('.pays').scroll_into_view_if_needed(); look('tune-pays'); pg.fill('[name=own]', '十八學士十八學士十八學士'); pg.press('[name=own]', 'Enter'); pg.locator('.mine').scroll_into_view_if_needed(); look('tune-worth'); pg.click('.back'); pg.wait_for_selector('.tabs'); tap('start'); pg.wait_for_selector('.who'); look('empty')
                def win(a, frm, f, by=None): tap('won', a); tap('from', frm); tap('f', f); by is None or tap('by', by)
                win(0, -1, 13, 3); look('win'); tap('put'); win(1, 0, 3); tap('put'); win(3, 2, 8); look('thrown'); tap('put')
                tap('multi'); tap('mfrom', 0); [tap('mf', f'{f}.{i}') for i, f in ((1, 13), (2, 9), (3, 3))]; look('multi'); tap('put'); tap('fineNew'); tap('fw', 1); look('fine'); tap('put')
                tap('won', 2); tap('from', -1); tap('help'); [tap('tick', k) for k in ('pure', 'concealed', 'lastDraw', 'flower', 'flower')]; look('table'); tap('use'); look('used'); tap('put'); look('book'); pg.locator('.ln').nth(2).click(); look('edit'); tap('strike'); look('edit-sure'); pg.click('.x'); tap('menu'); look('menu'); pg.click('.x')
                tap('end'); look('end'); tap('finish'); pg.wait_for_timeout(500); look('sealed'); pg.click('.back'); pg.wait_for_selector('.run'); look('home-full'); pg.locator('footer').scroll_into_view_if_needed(); look('home-end'); c.close()
                fails += bool(bad); print(f'{name:22} {w}x{h} {lang} |', 'fine' if not bad else '\n      ' + '\n      '.join(f'{k}: {x}' for k, x in bad[:20]), flush=True)
        print('errors', errs); b.close()
    return 1 if fails or errs else 0
if __name__ == '__main__': sys.exit(main())
