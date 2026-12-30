# 留局 on a real server: the host puts a match away, the group continues it with the same tiles, everybody goes home, and it is still there.
# Starts its own server, on which "an hour" is 12 seconds. Run: python3 tests/browser/savedlive.py [folder for pictures]
import json, os, signal, subprocess, sys, time, urllib.request
PORT = 8797; KEEP = 12
import match, phones; from phones import *
URL = phones.URL = f'http://127.0.0.1:{PORT}'
OUT = sys.argv[1] if len(sys.argv) > 1 else None; ROOT = match.ROOT; bad = []; subprocess.run(['rm', '-rf', '/tmp/hm-saved'])
def ok(what, good, more=''): print('ok  ' if good else 'FAIL', what, '' if good else more, flush=True); good or bad.append(what)
def server():
    p = subprocess.Popen(['npx', 'wrangler', 'dev', '--port', str(PORT), '--ip', '127.0.0.1', '--var', 'TEST_PACE:0.05', '--var', f'TEST_KEEP:{KEEP * 1000}', '--persist-to', '/tmp/hm-saved'], cwd=ROOT, env={**os.environ, 'WRANGLER_SEND_METRICS': 'false', 'WRANGLER_HIDE_BANNER': 'true', 'CI': '1'}, stdout=open('/tmp/hm-saved.log', 'a'), stderr=subprocess.STDOUT, start_new_session=True)
    for _ in range(80):
        time.sleep(.5)
        try: urllib.request.urlopen(URL, timeout=2); return p
        except Exception: pass
    os.killpg(p.pid, signal.SIGTERM); raise SystemExit('the server did not start')
srv = server(); code = open(os.path.join(ROOT, 'src/standin.js')).read().replace('../public/js/', '/js/')
OFF = "() => { const W = WebSocket; window.__W ??= W; window.WebSocket = class { constructor() { this.readyState = 3; setTimeout(() => this.onclose?.(), 20); } close() {} send() {} }; __t.net.hour = %d; __t.net.ws.close(); }" % (KEEP * 1000 - 2000)
ON = '() => { window.WebSocket = window.__W; }'
MINE = "(() => { const v = __t.R.v, s = v.seats[__t.R.me]; return JSON.stringify([__t.R.me, s.hand, v.seats.map(p => [p.melds, p.flowers, p.wind]), v.thrown, v.scores, v.left, v.hand, v.round, v.dealer, v.phase, v.turn]); })()"
try:
    with sync_playwright() as p:
        ph = Phones(p, 780, 360); ph.make_family(); key = ph.family; ph.family = None; shot = lambda x, n: OUT and x.screenshot(path=f'{OUT}/saved-{n}.png')
        def go(hash, w=780, h=360):
            c = ph.b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=2, has_touch=True, is_mobile=True); pg = c.new_page(); pg.on('pageerror', lambda e: ph.errs.append(str(e))); pg.route('**/test/standin.js', lambda r: r.fulfill(body=code, content_type='text/javascript')); pg.goto(f'{URL}/?test=1{hash}'); return pg
        fam = lambda n, **k: go(f'#g.{key}.{n}', **k); said = lambda x: x.inner_text('#said'); read = lambda q: (setattr(ph, 'family', key), ph.read(q), setattr(ph, 'family', None))[1]
        def until(q, f, s=20): # the record is a moment behind the table
            for _ in range(s * 4):
                d = read(q)
                if f(d): return d
                time.sleep(.25)
            return read(q)
        four = [fam(n, **({'w': 390, 'h': 760} if n == 4 else {})) for n in (1, 2, 3, 4)]; [x.wait_for_selector('.lob') for x in four]; a, b, c, d = four; a.wait_for_function('__t.R.seats.every(s => s && s.here)'); ok('at first there is nothing to continue', a.locator('.kept').count() == 0)
        a.click('.big'); [x.wait_for_function("__t.R.phase === 'play'") for x in four]; [match.pilot(x) for x in four]; a.wait_for_function("__t.R.v.hand >= 2 && __t.R.v.thrown.length > 8 && __t.R.v.phase === 'turn'", timeout=120000); [x.evaluate('window.__go = false') for x in four]; time.sleep(1.2); before = [x.evaluate(MINE) for x in four]
        # ---- the host puts it away ----
        b.click('#gear', force=True); ok('only the host has the button', b.locator('[data-a=saveGame]').count() == 0); b.click('#sheet [data-a=close]'); a.click('#gear', force=True); shot(a, 'menu'); a.click('[data-a=saveGame]'); ok('it asks once more', a.evaluate("__t.R.phase") == 'play' and '收枱' in a.inner_text('[data-a=saveGame]')); a.click('[data-a=saveGame]')
        [x.wait_for_function("!__t.R && document.querySelector('#said').textContent.includes('10 天')", timeout=9000) for x in four]; [x.wait_for_selector('#kept', timeout=9000) for x in four]; ok('everybody is told that it can be continued, and sees it on the front page: ' + b.inner_text('#kept'), '1' in b.inner_text('#kept')); shot(d, 'front'); shot(b, 'front-sideways')
        m = until('matches', lambda q: q['matches'][0]['saved'])['matches'][0]; ok('it counts as unfinished, without places', m['counts'] and not m['finished'] and all(r['place'] is None for r in m['results'])); first = m['id']
        raw = json.dumps([read(q) for q in ('everything', 'matches', 'board', 'people', 'saves/1', 'review/' + first, 'game/' + first)]); hand = json.loads(before[0])[1]; ok('nothing of the stopped hand can be read from the record', '"table"' not in raw and 'token-' not in raw and str(json.loads(before[1])[1]).replace(' ', '') not in raw.replace(' ', '')); ok('and without the key there is nothing to read', a.evaluate("fetch('/api/family/saves/1', { headers: { 'X-Family': 'zzzzzzzzzzzz' } }).then(r => r.status)") == 404)
        d.tap('#king'); d.wait_for_selector('#over .tg'); ok('the board marks it: ' + d.inner_text('#over .tg'), d.inner_text('#over .tg') == '留局中'); d.locator('#over .tg').first.scroll_into_view_if_needed(); shot(d, 'board'); d.go_back(); d.wait_for_selector('#over', state='hidden')
        # ---- continued from the front page, by somebody else and in another order ----
        c.click('#kept'); c.wait_for_selector('.kp'); shot(c, 'list'); c.click('[data-b^=cont]'); c.wait_for_function("__t.R?.phase === 'play'", timeout=15000); ok('one tap from the front page opens it, in the same seat', c.evaluate(MINE) == before[2]); ok('and it waits for the others', c.evaluate('__t.R.paused')); c.wait_for_selector('#sheet[data-kind=lost]:not([hidden])'); shot(c, 'waiting')
        for i, x in ((3, d), (0, a), (1, b)): x.wait_for_timeout(200); x.click('#joinLink'); x.wait_for_function("__t.R?.phase === 'play'", timeout=15000)
        time.sleep(.6); ok('the others only join the table, and every phone has its own tiles back', [x.evaluate(MINE) for x in four] == before, [x.evaluate(MINE)[:80] for x in four]); ok('the game goes on', not a.evaluate('__t.R.paused')); s = until('saves/1', lambda q: not q['list']); ok('and it is no longer on the list', s['list'] == [])
        [x.evaluate('window.__go = true') for x in four]; a.wait_for_function("__t.R.v.hand >= 3 && __t.R.v.thrown.length > 3 && __t.R.v.phase === 'turn'", timeout=120000); [x.evaluate('window.__go = false') for x in four]; time.sleep(1); before = [x.evaluate(MINE) for x in four]
        # ---- everybody simply goes home ----
        [x.evaluate(OFF) for x in four]; time.sleep(KEEP + 9); until('saves/2', lambda q: q['list']); [x.evaluate(ON) for x in four]; [x.wait_for_function("!__t.R && document.querySelector('#said').textContent.includes('留低')", timeout=20000) for x in four]; ok('an hour with nobody there: phones that wake up are told it was put away: ' + said(b), True); [x.wait_for_selector('#kept', timeout=9000) for x in four]
        # ---- from the waiting room, by the host only ----
        b.click('#joinLink'); b.wait_for_selector('.lob .kept'); a.click('#joinLink'); a.wait_for_selector('.lob .kept'); shot(b, 'lobby'); a.click('.lob .kept'); a.wait_for_selector('.kp'); ok('someone who is not the host can look, but not choose', a.locator('[data-b^=cont]').is_disabled()); a.go_back(); b.click('.lob .kept'); b.wait_for_selector('.kp'); b.click('[data-b^=cont]'); [x.wait_for_function("__t.R?.phase === 'play'", timeout=15000) for x in (a, b)]; time.sleep(.4); ok('from the waiting room both get their own seats and tiles back', [a.evaluate(MINE), b.evaluate(MINE)] == before[:2])
        for s in (2, 3): a.wait_for_selector(f'[data-cover="{s}"]'); a.click(f'[data-cover="{s}"]'); time.sleep(.3) # whoever was host then is host again
        ok('computers can play for the two who are not there', not b.evaluate('__t.R.paused')); [x.evaluate('window.__go = true') for x in (a, b)]; b.wait_for_timeout(2500)
        # ---- somebody else tries to open another table's match ----
        [x.evaluate('window.__go = false') for x in (a, b)]; e = c; e.click('#openB'); e.wait_for_selector('.lob'); e.evaluate("__t.net.send({ k: 'resume', id: '%s' })" % first); e.wait_for_function("document.querySelector('.lob').textContent.includes('未能繼續')", timeout=9000); ok('a match that is being played cannot be opened at a second table', e.evaluate('__t.R.phase') == 'lobby'); e.click('.lob .back')
        # ---- the last one to leave ----
        a.click('#gear', force=True); ok('while others are there, leaving hands over to a computer', '電腦' in a.inner_text('#sheet [data-a=leave]')); a.click('#sheet [data-a=leave]'); a.click('#sheet [data-a=leave]'); a.wait_for_function('!__t.R'); b.wait_for_function('__t.R.seats.filter(s => s.bot).length === 1')
        # c and d still hold seats that a computer looks after; they come back and leave too
        for x in (c, d): x.wait_for_timeout(300); x.click('#joinLink'); x.wait_for_function("__t.R?.phase === 'play'", timeout=15000); x.click('#gear', force=True); x.click('#sheet [data-a=leave]'); x.click('#sheet [data-a=leave]'); x.wait_for_function('!__t.R')
        b.click('#gear', force=True); ok('the last one is told that leaving keeps it: ' + b.inner_text('#sheet [data-a=leave]'), '10' in b.inner_text('#sheet [data-a=leave]')); shot(b, 'last-one'); b.click('#sheet [data-a=leave]'); b.click('#sheet [data-a=leave]'); b.wait_for_function("!__t.R && document.querySelector('#said').textContent.includes('10 天')"); b.wait_for_selector('#kept', timeout=9000); ok('and it is on the list at once', len(read('saves/2')['list']) == 1)
        # ---- to the end ----
        b.click('#kept'); b.click('[data-b^=cont]'); b.wait_for_function("__t.R?.phase === 'play'", timeout=15000)
        for x in (a, c, d): x.wait_for_timeout(200); x.click('#joinLink'); x.wait_for_function("__t.R?.phase === 'play'", timeout=15000)
        ok('everyone who had left for good is back in their own seat', [x.evaluate('__t.R.me') for x in four] == [json.loads(q)[0] for q in before]); [x.evaluate('window.__go = true') for x in four]; [x.wait_for_function("__t.R?.phase === 'end'", timeout=300000) for x in four]; m = until('matches', lambda q: q['matches'][0]['finished']); m = m['matches']; ok('played to 埋單: one finished match with places', len(m) == 1 and m[0]['id'] == first and m[0]['finished'] and sum(r['place'] is not None for r in m[0]['results']) >= 2, m[0]['results']); ok('its points add up with the computers’ share', abs(sum(m[0]['scores']) - 8000) == 0); a.wait_for_selector('.endw .after', timeout=20000); shot(a, 'end')
        g = read('game/' + first); ok(f"every hand is there once ({len(g['list'])})", [h['n'] for h in g['list']] == list(range(1, len(g['list']) + 1)) and all(h['result'] for h in g['list'])); ok('no page errors', not ph.errs, ph.errs)
finally: os.killpg(srv.pid, signal.SIGTERM)
print('\nFAIL ' + '; '.join(bad) if bad else '\nPASS'); sys.exit(1 if bad else 0)
