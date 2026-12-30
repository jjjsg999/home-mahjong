# 雀王榜 from start to finish on a real server: four phones play a match to the end, see what it did to the board, look round it, and play again.
# Starts its own server. Run: python3 tests/browser/boardlive.py [folder for pictures]
import json, subprocess, sys
from match import *
OUT = sys.argv[1] if len(sys.argv) > 1 else None; bad = []
def drag(x, x0, y0, x1, y1): # a real finger
    f = x.context.new_cdp_session(x); f.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': x0, 'y': y0}]})
    for i in range(1, 16): f.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': [{'x': x0 + (x1 - x0) * i / 15, 'y': y0 + (y1 - y0) * i / 15}]}); x.wait_for_timeout(16)
    f.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
def ok(what, good, more=''): print('ok  ' if good else 'FAIL', what, '' if good else more, flush=True); good or bad.append(what)
subprocess.run(['rm', '-rf', '/tmp/hm-state']); srv = server(); code = open(os.path.join(ROOT, 'src/standin.js')).read().replace('../public/js/', '/js/')
try:
    with sync_playwright() as p:
        ph = Phones(p, 780, 360); new = ph.new; shot = lambda x, n: OUT and x.screenshot(path=f'{OUT}/live-{n}.png')
        def prepared(name, hash='', **k): pg = new(name, hash, **k); pg.route('**/test/standin.js', lambda r: r.fulfill(body=code, content_type='text/javascript')); return pg
        ph.new = prepared; ph.make_family(); key = ph.family
        a = ph.new(NAMES[0]); a.click('[data-a=open]'); a.wait_for_selector('.lob'); table = a.evaluate('__t.R.code')
        for i in (1, 2): x = ph.new(NAMES[i], '#' + table); x.click('#joinLink'); x.wait_for_selector('.lob')
        d = ph.new(NAMES[3], '#' + table, viewport={'width': 390, 'height': 760}); d.click('#joinLink'); d.wait_for_selector('.lob'); b, c = ph.pages[1:3] # one phone is held upright, with the table drawn sideways on it
        # before anything has counted
        fresh = ph.b.new_page(viewport={'width': 390, 'height': 760}); fresh.on('pageerror', lambda e: ph.errs.append('fresh: ' + str(e))); fresh.goto(f'{URL}/?test=1#f.{key}'); fresh.wait_for_function("document.querySelector('#king').textContent.includes('懸空')"); fresh.click('#king'); fresh.wait_for_selector('.throne'); ok('before the first match the throne is empty', True); shot(fresh, 'empty'); fresh.go_back(); fresh.wait_for_selector('#over', state='hidden')
        ph.code = table; ph.start(); [pilot(x) for x in ph.pages]
        # ☰ during the match
        a.wait_for_function("__t.R.v.hand >= 3 && __t.R.v.phase !== 'over'", timeout=120000); a.evaluate('window.__go = false'); a.click('#gear', force=True); a.click('[data-a=soFar]'); a.wait_for_selector('#sheet .hands li')
        s = a.evaluate("""() => ({ n: document.querySelectorAll('#sheet .hands li').length, hand: __t.R.v.hand, over: __t.R.v.phase === 'over', left: [...document.querySelectorAll('.res4 li')].map(l => l.lastElementChild.textContent.replace('−', '-').replace(/[+,]/g, '') * 1).sort((x, y) => x - y), real: __t.R.v.scores.map(s => s - 2000).sort((x, y) => x - y) })"""); ok(f'本場戰況 lists the {s["n"]} hands so far and the points at the table', s['n'] == (s['hand'] if s['over'] else s['hand'] - 1) and s['left'] == s['real'], s); shot(a, 'so-far'); a.click('#sheet [data-a=close]'); a.evaluate('window.__go = true')
        def end(): [x.wait_for_function("__t.R.phase === 'end'", timeout=240000) for x in ph.pages]; [x.wait_for_selector('.endw .after', timeout=20000) for x in ph.pages]
        end(); r = a.evaluate('__t.R.results'); n = a.evaluate("[document.querySelector('.news').textContent, document.querySelectorAll('.after tbody tr').length, document.querySelector('.fin em')?.textContent]"); first = [x['name'] for x in r if x['place'] == 1]
        ok('after the match every phone shows the board: ' + n[0], n[0].startswith('第一位雀王') and any(f in n[0] for f in first) and n[1] == 4 and n[2] in ('冠軍', None), n); shot(a, 'end'); shot(d, 'end-upright')
        pts = {x['name']: x['pts'] for x in r}; a.click('.after [data-b=open]'); a.wait_for_selector('#sheet .howto'); rows = a.evaluate("[...document.querySelectorAll('#sheet .rank tbody tr')].map(t => [t.querySelector('.nm2').textContent, t.querySelector('.p').textContent.replace('−', '-').replace(/[+,]/g, '') * 1])"); ok('the board has the same points as the final scores', dict(rows) == pts, [rows, pts])
        a.click('#sheet .rank [data-b^=person]'); a.wait_for_selector('#sheet .quad'); a.click('#sheet .bars button'); a.wait_for_selector('#sheet .hands li'); hands = a.evaluate("document.querySelectorAll('#sheet .hands li').length"); ok(f'a person, then the match with its {hands} hands', hands == a.evaluate('__t.R.v.hand')); a.click('#sheet [data-b=back]'); a.wait_for_selector('#sheet .bars'); a.go_back(); a.wait_for_selector('#sheet .howto'); a.click('[data-b=back]'); a.wait_for_selector('.endw'); ok('back, by the button and by the phone, one page at a time', a.evaluate("__t.R.phase") == 'end')
        # held upright: a real finger scrolls the board that is drawn sideways
        d.tap('.after [data-b=open]'); d.wait_for_selector('#sheet .howto'); d.tap('#sheet .howto .how'); d.wait_for_selector('.guide'); at = lambda: d.evaluate("document.querySelector('#sheet .sheet').scrollTop"); d.evaluate("document.querySelector('#sheet .sheet').scrollTop = 0"); drag(d, 150, 560, 290, 560); d.wait_for_timeout(500); moved = at(); ok(f'on an upright phone a finger scrolls the board that lies sideways ({round(moved)} px)', moved > 40 and d.evaluate("document.querySelector('#stage').scrollTop") == 0, moved); shot(d, 'guide-upright'); d.go_back(); d.wait_for_selector('.endw')
        fresh.reload(); fresh.wait_for_selector('#king b'); ok('the front page names the 雀王: ' + fresh.inner_text('#king b'), fresh.inner_text('#king b') in first); fresh.set_viewport_size({'width': 390, 'height': 760}); fresh.click('#king'); fresh.wait_for_selector('#over .rank'); shot(fresh, 'board'); fresh.click('#over [data-b=guide]'); ok('the guide opens', fresh.locator('.guide h3').count() == 8)
        # the waiting room, and a friend who has no key
        a.evaluate('window.__go = true'); a.click('[data-a=again]'); [x.wait_for_selector('.lob') for x in ph.pages]; b.click('.foot [data-a=board]'); b.wait_for_selector('#over .rank'); b.click('[data-b=back]'); b.wait_for_selector('#over', state='hidden'); ok('the waiting room leads to the board and back', b.locator('.lob').count() == 1)
        c.click('.foot [data-a=board]'); c.wait_for_selector('#over .rank'); ph.start(); ok('a match that starts takes everyone to the table, even from the board', c.is_hidden('#over') and c.is_hidden('#sheet'))
        end(); mv = a.evaluate("[document.querySelector('.news').textContent, [...document.querySelectorAll('.after .mv')].map(e => e.textContent)]"); ok('the second match shows who moved: ' + ' '.join(mv[1]) + ' / ' + mv[0], '新上榜' not in ' '.join(mv[1])); shot(a, 'end-second')
        # a match that is stopped does not count, and says so
        a.click('[data-a=again]'); [x.wait_for_selector('.lob') for x in ph.pages]; ph.start(); a.wait_for_function('__t.R.v.hand >= 2', timeout=90000); a.evaluate("__t.net.send({ k: 'end' })"); [x.wait_for_selector('.nc', timeout=9000) for x in ph.pages]; a.wait_for_selector('.after', timeout=20000); ok('a match that was stopped says that it has no places: ' + a.inner_text('.nc'), '沒有名次' in a.inner_text('.nc')); shot(a, 'stopped')
        d2 = ph.read('board'); ok('and the board has its points, without places', [(m['counts'], m['finished']) for m in d2['matches']] == [(True, False), (True, True), (True, True)] and all(r['place'] is None for r in d2['matches'][0]['results']) and len(d2['matches'][0]['results']) == 4, d2['matches'][0]); full = json.dumps(ph.read('game/' + d2['matches'][1]['id'])); ok('a match page never carries the wall or the moves', '"wall"' not in full and '"log"' not in full and '"full"' not in full)
        # someone without the group's key
        x = ph.b.new_page(); no = x.goto(URL) and x.evaluate("w => Promise.all(w.map(p => fetch('/api/family/' + p, { headers: { 'X-Family': 'zzzzzzzzzzzz' } }).then(r => r.status)))", ['board', 'people', 'game/' + d2['matches'][1]['id']]); ok('without the key there is nothing to read', no == [404, 404, 404], no); ok('and no 雀王 on that front page', x.is_hidden('#king'))
        ok('no page errors', not ph.errs, ph.errs)
finally: stop(srv)
print('\nFAIL ' + '; '.join(bad) if bad else '\nPASS'); sys.exit(1 if bad else 0)
