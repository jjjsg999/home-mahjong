# Computers that fill in for people, on real screens: starting alone, joining, breaks, a dropped phone, leaving, and the final places.
# Starts its own server, with the short waits cut down. Run: python3 tests/browser/standins.py [folder for pictures]
import os, signal, subprocess, sys, time, urllib.request
PORT = 8797; os.environ['URL'] = f'http://127.0.0.1:{PORT}'
from phones import *
from match import PILOT, ROOT
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp'; subprocess.run(['rm', '-rf', '/tmp/hm-standins'])
srv = subprocess.Popen(['npx', 'wrangler', 'dev', '--port', str(PORT), '--ip', '127.0.0.1', '--var', 'TEST_PACE:0.15', '--persist-to', '/tmp/hm-standins'], cwd=ROOT, env={**os.environ, 'WRANGLER_SEND_METRICS': 'false', 'WRANGLER_HIDE_BANNER': 'true', 'CI': '1'}, stdout=open('/tmp/hm-standins.log', 'w'), stderr=subprocess.STDOUT, start_new_session=True)
bad = []; ok = lambda what, cond: (print(('ok   ' if cond else 'FAIL ') + what, flush=True), None if cond else bad.append(what)); CODE = open(os.path.join(ROOT, 'src/standin.js')).read().replace('../public/js/', '/js/')
LET = '() => { const v = __t.R.v; if (v.ask && !v.ask.throw) document.querySelector(".act.pass")?.click(); }'
try:
    for _ in range(80):
        time.sleep(.5)
        try: urllib.request.urlopen(URL, timeout=2); break
        except Exception: pass
    with sync_playwright() as p:
        ph = Phones(p, 760, 350); ph.make_family(); key = ph.family; ph.family = None; bots = lambda z: z.evaluate('__t.R.seats.filter(s => s.bot).length'); me = lambda z: z.evaluate('__t.R.me'); shot = lambda z, n: z.screenshot(path=f'{OUT}/{n}.png')
        def go(hash, **size): pg = ph.b.new_context(**{**ph.size, **size}).new_page(); pg.on('pageerror', lambda e: ph.errs.append(str(e))); pg.route('**/test/standin.js', lambda r: r.fulfill(body=CODE, content_type='text/javascript')); pg.goto(f'{URL}/?test=1{hash}'); return pg
        fam = lambda n, **size: go(f'#g.{key}.{n}', **size); up = dict(viewport={'width': 393, 'height': 760})
        # ---- alone at the family table ----
        a = fam(1); a.wait_for_selector('.lob'); ok('one person can start: ' + a.inner_text('.big'), a.is_enabled('.big') and '3' in a.inner_text('.big')); a.click('[data-set=level][data-val=strong]'); a.wait_for_function("__t.R.set.level === 'strong'"); a.click('.big'); a.wait_for_function("__t.R.phase === 'play'"); ok('computers take the other three seats', bots(a) == 3)
        a.wait_for_timeout(1500); before = a.evaluate('__t.R.v.hand')
        # ---- a second person comes in by the family link ----
        b = fam(2, **up); b.wait_for_selector('[data-seat]'); b.wait_for_timeout(200); shot(b, 's1-choose'); ok('the next person chooses a computer\'s seat: ' + b.inner_text('.free').replace('\n', ' '), b.locator('[data-seat]').count() == 3); b.tap('[data-seat="2"]'); b.wait_for_function("__t.R?.phase === 'play'"); b.wait_for_selector('.sat'); ok('and plays at once, in the same hand', me(b) == 2 and bots(a) == 2 and b.evaluate('(__t.R.v.seats[2].hand || []).length') >= 1 and b.evaluate('__t.R.v.hand') == before); b.context.close()
        a.wait_for_selector('#sheet[data-kind=lost]:not([hidden])', timeout=12000); a.wait_for_timeout(200); shot(a, 's2-lost'); q = a.evaluate('__t.R.v.q'); a.wait_for_timeout(1500); ok('a phone that drops still stops the table', a.evaluate('__t.R.v.q') == q); a.click('[data-cover="2"]'); a.wait_for_function('!__t.R.paused'); a.wait_for_selector('#top .cpu'); ok('until the host lets a computer play: ' + a.inner_text('#top .cpu'), True)
        b = fam(2); b.wait_for_function("__t.R?.phase === 'play'"); ok('back on the line: the seat is theirs again', me(b) == 2 and b.evaluate('!__t.R.seats[2].rest')); b.wait_for_timeout(300)
        # ---- a break ----
        a.evaluate("document.querySelector('#gear').click()"); a.wait_for_timeout(150); shot(a, 's3-menu'); a.click('#sheet [data-a=rest]'); a.wait_for_selector('.imback'); b.wait_for_selector('#top .cpu'); a.wait_for_timeout(400); shot(a, 's4-break'); q = a.evaluate('__t.R.v.q')
        for _ in range(60): b.evaluate(LET); b.evaluate("() => { const v = __t.R.v; if (v.ask?.throw) { const id = v.drawn ?? v.seats[__t.R.me].hand.at(-1), e = document.querySelector(`[data-tile='${id}']`); e?.click(); document.querySelector(`[data-tile='${id}']`)?.click(); } }"); b.wait_for_timeout(120)
        ok('on a break the table goes on without them', a.evaluate('__t.R.v.q') > q + 8); ok('and their own tiles cannot be thrown by a tap', a.evaluate("() => { const q = __t.R.v.q, e = document.querySelector('[data-tile]'); e?.click(); document.querySelector('[data-tile]')?.click(); return !document.querySelector('.act'); }"))
        (a.click('.imback') if a.is_visible('.imback') else a.click('#sheet [data-a=iAmBack]')); a.wait_for_function('!__t.R.seats[__t.R.me].rest'); ok('one tap and they are back', a.locator('.imback').count() == 0)
        # ---- leaving for good, and coming back after all ----
        b.evaluate("document.querySelector('#gear').click()"); b.click('#sheet [data-a=leave]'); b.wait_for_timeout(150); label = b.inner_text('#sheet [data-a=leave]'); b.click('#sheet [data-a=leave]'); b.wait_for_function('!__t.R'); a.wait_for_function('__t.R.seats[2].bot'); ok(f'leaving asks first ({label}), then a computer carries on', not a.evaluate('__t.R.paused'))
        b.click('#joinLink'); b.wait_for_function("__t.R?.phase === 'play'"); ok('coming back after all: straight to the old seat', me(b) == 2)
        # ---- a friend by the QR code, and a fifth person ----
        c, d = fam(3), fam(4); [z.wait_for_selector('[data-seat]') for z in (c, d)]; c.click('[data-seat="1"]'); c.wait_for_function("__t.R?.phase === 'play'"); d.click('[data-seat="1"]'); d.wait_for_function("__t.R?.phase === 'play' || document.querySelectorAll('[data-seat]').length === 1"); d.locator('[data-seat]').count() and d.click('[data-seat]'); d.wait_for_function("__t.R?.phase === 'play'"); ok('two reach for one seat: one gets it, the other takes the last', me(d) == 3 and bots(a) == 0)
        e = go(f'#f.{key}'); e.wait_for_selector('.other'); e.click('.other'); e.fill('#name', '表哥'); e.click('#joinLink'); e.wait_for_function("document.querySelector('#said').textContent.includes('坐滿')"); ok('with four people the table is full', True); e.context.close()
        c.evaluate("document.querySelector('#gear').click()"); c.click('#sheet [data-a=leave]'); c.wait_for_timeout(150); c.click('#sheet [data-a=leave]'); a.wait_for_function('__t.R.seats[1].bot')
        # ---- to the end ----
        [z.evaluate(PILOT) for z in (a, b, d)]; a.wait_for_function("__t.R.phase === 'end'", timeout=240000); a.wait_for_selector('.fin'); a.wait_for_timeout(300); shot(a, 's5-final'); r = a.evaluate('__t.R.results'); ok('final places, for the people only: ' + ', '.join(f"{x['name']} {x['pts']:+d} place {x['place']}" for x in r), len(r) == 4 and not r[2]['stayed'] and r[2]['place'] is None and sorted(x['place'] for x in r if x['place'])[0] == 1 and a.locator('.fin li').count() == 5)
        ph.family = key; m = ph.read('matches')['matches'][0]; ph.family = None; ok('and the family record has the same', m['counts'] and [(x['m'], x['pts'], x['place']) for x in m['results']] == [(i + 1, x['pts'], x['place']) for i, x in zip((0, 1, 2, 3), r)])
        a.click('.fin .go'); a.wait_for_selector('.lob'); ok('back in the waiting room the computers are gone', a.evaluate('__t.R.seats.filter(Boolean).every(s => !s.bot)')); ok('no page errors', not ph.errs); print(ph.errs or '')
finally: os.killpg(srv.pid, signal.SIGTERM)
print('PASS' if not bad else f'FAILED: {bad}'); sys.exit(bool(bad))
