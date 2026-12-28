# Between hands: every phone shows who has pressed 準備好 and who is still looking. Starts its own server. Run: python3 tests/browser/roundend.py [folder for pictures]
import subprocess, sys
from match import *
OUT = sys.argv[1] if len(sys.argv) > 1 else None; HAND = PILOT.replace("{ c.hands++; return b.click(); }", "return;"); assert HAND != PILOT; bad = []
def ok(what, good, more=''): print('ok  ' if good else 'FAIL', what, '' if good else more); good or bad.append(what)
MARKS = "() => Object.fromEntries([...document.querySelectorAll('.res .row')].map(r => [r.querySelector('.nm').textContent, r.querySelector('.see, .off').textContent.replace('✓ ', '')]))"
subprocess.run(['rm', '-rf', '/tmp/hm-state']); srv = server(); code = open(os.path.join(ROOT, 'src/standin.js')).read().replace('../public/js/', '/js/')
try:
    with sync_playwright() as p:
        def begin(n):
            ph = Phones(p, 780, 360); new = ph.new
            def prepared(*a, **k): pg = new(*a, **k); pg.route('**/test/standin.js', lambda r: r.fulfill(body=code, content_type='text/javascript')); return pg
            ph.new = prepared; ph.table(n); ph.start(full=n == 4); [x.evaluate(HAND) for x in ph.pages]; return ph
        marks = lambda x: x.evaluate(MARKS); go = lambda x: x.inner_text('.res .go'); over = lambda ph: [x.wait_for_selector('.res', timeout=90000) for x in ph.pages]; shot = lambda x, n: OUT and x.screenshot(path=f'{OUT}/{n}.png')
        def seen(x, want): 
            try: x.wait_for_function('([w, f]) => JSON.stringify(Object.entries((0, eval)(f)()).sort()) === JSON.stringify(Object.entries(w).sort())', arg=[want, MARKS], timeout=9000); return True
            except Exception: return False
        L, G = '看牌中', '準備好'; ph = begin(4); a, b, c, d = ph.pages; over(ph); all4 = dict.fromkeys(NAMES, L)
        ok('at first everyone is still looking', all(seen(x, all4) for x in ph.pages), [marks(x) for x in ph.pages]); ok('and every button says 準備好', all(go(x) == G for x in ph.pages))
        b.click('.res .go'); want = {**all4, NAMES[1]: G}; ok('one presses: all four phones show who', all(seen(x, want) for x in ph.pages), [marks(x) for x in ph.pages]); ok('and that phone names those it waits for: ' + go(b), all(n in go(b) for n in (NAMES[0], NAMES[2], NAMES[3])) and NAMES[1] not in go(b) and b.is_disabled('.res .go')); shot(a, 'one-ready')
        c.click('.res .go'); d.click('.res .go'); ok('the last one is told: ' + (seen(a, {**all4, **dict.fromkeys(NAMES[1:], G)}) and go(a) or ''), go(a) == '準備好（只等你）'); ok('the others wait for that one only: ' + go(c), go(c) == f'等{NAMES[0]}…'); shot(a, 'only-me'); shot(c, 'waiting')
        hand = a.evaluate('__t.R.v.hand'); a.click('.res .go'); [x.wait_for_selector('.res', state='detached', timeout=9000) for x in ph.pages]; ok('then the next hand begins for everyone', all(x.evaluate('__t.R.v.phase') != 'over' for x in ph.pages))
        over(ph); d.evaluate("() => { const W = WebSocket; window.WebSocket = class { constructor() { this.readyState = 3; setTimeout(() => this.onclose?.(), 20); } close() {} send() {} }; __t.net.ws.close(); }"); a.wait_for_selector('.res .off', timeout=40000); ok('someone drops between hands: the others see it', marks(a)[NAMES[3]] == '斷了線' and marks(b)[NAMES[3]] == '斷了線'); shot(a, 'dropped')
        ok('only the host can let a computer play', a.locator('.res [data-cover]').count() == 1 and b.locator('.res [data-cover]').count() == 0); a.click('.res [data-cover]'); ok('and then nobody waits for that seat', seen(b, {**all4, NAMES[3]: '電腦代打'}), marks(b)); [x.click('.res .go') for x in (a, b, c)]; a.wait_for_selector('.res', state='detached', timeout=9000); ok('the next hand begins without them', a.evaluate('__t.R.v.phase') != 'over'); errs = [e for e in ph.errs]
        ph2 = begin(2); a, b = ph2.pages; over(ph2); m = marks(a); ok('computers are ready from the start', sorted(m.values()) == sorted([L, L, G, G]) and m[NAMES[0]] == L and m[NAMES[1]] == L, m); shot(a, 'with-computers'); b.click('.res .go'); a.wait_for_function("document.querySelector('.res .go').textContent.includes('只等你')"); ok('with two people, the second is told at once', True); ok('no page errors', not errs and not ph2.errs, errs + ph2.errs)
finally: stop(srv)
print('\nFAIL' if bad else '\nPASS'); sys.exit(1 if bad else 0)
