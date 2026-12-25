# Who may sit at a group's own table, and when a table is let go. Starts its own server, on which "an hour" is 15 seconds.
# The QR code is read from the screen as a camera would (needs zxing-cpp and Pillow). Run: python3 tests/browser/release.py
import os, signal, subprocess, sys, time, urllib.request
PORT = 8798; KEEP = 15; os.environ['URL'] = f'http://127.0.0.1:{PORT}'
import io, zxingcpp
from PIL import Image, ImageOps
from phones import *
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'); subprocess.run(['rm', '-rf', '/tmp/hm-release'])
def server():
    p = subprocess.Popen(['npx', 'wrangler', 'dev', '--port', str(PORT), '--ip', '127.0.0.1', '--var', 'TEST_PACE:0.2', '--var', f'TEST_KEEP:{KEEP * 1000}', '--persist-to', '/tmp/hm-release'], cwd=ROOT, env={**os.environ, 'WRANGLER_SEND_METRICS': 'false', 'WRANGLER_HIDE_BANNER': 'true', 'CI': '1'}, stdout=open('/tmp/hm-release.log', 'a'), stderr=subprocess.STDOUT, start_new_session=True)
    for _ in range(80):
        time.sleep(.5)
        try: urllib.request.urlopen(URL, timeout=2); return p
        except Exception: pass
    raise SystemExit('the server did not start')
srv = server()
bad = []; ok = lambda what, cond: (print(('ok   ' if cond else 'FAIL ') + what, flush=True), None if cond else bad.append(what))
def scan(pg): f = zxingcpp.read_barcodes(ImageOps.expand(Image.open(io.BytesIO(pg.locator('.qr').screenshot())).convert('RGB'), 40, 'white')); return f[0].text if f else ''
seats = lambda pg: pg.evaluate('__t.R ? __t.R.seats.map(s => s && (s.bot ? "bot" : s.name)) : null')
said = lambda pg: pg.inner_text('#said')
OFF = "() => { const W = WebSocket; window.__W ??= W; window.WebSocket = class { constructor() { this.readyState = 3; setTimeout(() => this.onclose?.(), 20); } close() {} send() {} }; __t.net.hour = %d; __t.net.ws.close(); }" % (KEEP * 1000 - 2000)
ON = '() => { window.WebSocket = window.__W; }'
try:
    with sync_playwright() as p:
        ph = Phones(p, 393, 760); ph.make_family(); key = ph.family; ph.family = None; sent = []
        def go(hash, watch=False):
            c = ph.b.new_context(**ph.size); pg = c.new_page(); pg.on('pageerror', lambda e: ph.errs.append(str(e)))
            if watch: pg.on('websocket', lambda w: (sent.append(w.url), w.on('framesent', lambda f: sent.append(str(f))), w.on('framereceived', lambda f: sent.append(str(f))))); pg.on('request', lambda r: sent.append(r.url + str(r.headers)))
            pg.goto(f'{URL}/?test=1{hash}'); return pg
        fam = lambda n: go(f'#g.{key}.{n}')
        # ---- alone at the group's table: practice goes elsewhere ----
        a = fam(1); a.wait_for_selector('.lob'); ok('alone at the family table, the button offers practice at another table', a.locator('[data-a=practise]').count() == 1 and a.locator('[data-a=fill]').count() == 0); a.wait_for_timeout(300); a.screenshot(path='/tmp/r1-alone.png', full_page=True)
        a.tap('[data-a=practise]'); a.wait_for_function("__t.R && __t.R.code.length === 4 && __t.R.seats.every(Boolean)"); ok('one tap: a table of its own, already filled', seats(a).count('bot') == 3); a.tap('.big'); a.wait_for_function("__t.R.phase === 'play'")
        b = fam(2); b.wait_for_selector('.lob'); ok('and the family table is free for the next person', seats(b) == ['芳姨', None, None, None])
        a.context.close()
        # ---- a friend scans the QR code ----
        url = scan(b); ok('the QR code can be read, and does not hold the family key: ' + url.replace(URL, ''), '#j.' in url and key not in url); b.screenshot(path='/tmp/r2-table.png')
        b.context.grant_permissions(['clipboard-read', 'clipboard-write']); b.evaluate("Object.defineProperty(navigator, 'share', { value: undefined })"); b.tap('[data-a=share]'); b.wait_for_timeout(300); ok('nor does the shared link', b.evaluate('navigator.clipboard.readText()').split('#')[1] == url.split('#')[1])
        hash = '#' + url.split('#')[1]; g = go(hash, True); g.wait_for_selector('#joinLink'); ok('the friend is asked for a name, not shown the family', g.is_visible('#name') and g.is_hidden('#who') and g.is_visible('#invite')); g.fill('#name', '小明'); g.wait_for_timeout(200); g.screenshot(path='/tmp/r3-friend.png'); g.tap('#joinLink'); g.wait_for_selector('.lob')
        ok('and sits at the table', seats(b)[1] == '小明'); g.reload(); g.wait_for_function('window.__t && __t.R'); ok('a reload brings the friend back to the same seat', g.evaluate('__t.R.me') == 1 and '#j.' in g.url)
        ok('the key never reached the friend’s phone', sent and not any(key in s for s in sent) and key not in g.evaluate('JSON.stringify({ ...localStorage, ...sessionStorage })') and key not in g.content())
        # ---- someone of the family scans the same code ----
        c = go(f'#f.{key}'); c.wait_for_selector('[data-member]'); c.tap('[data-member="3"]'); c.goto('about:blank'); c.goto(f'{URL}/?test=1{hash}'); c.wait_for_function("document.querySelector('#joinLink').textContent === '入我們的枱'"); c.tap('#joinLink'); c.wait_for_selector('.lob'); ok('a family phone that scans it is still known as family', seats(c)[2] == '阿傑' and '#g.' in c.url)
        d = go(hash.replace(hash[-3:], 'zzz')); d.fill('#name', '路人'); d.tap('#joinLink'); d.wait_for_function("document.querySelector('#said').textContent.includes('QR Code')"); ok('a wrong or old code is told so: ' + said(d), d.evaluate('!__t.R'))
        ok('two or more people can still fill the empty seats', b.locator('[data-a=fill]').count() == 1); b.tap('[data-a=fill]'); b.wait_for_function('__t.R.seats.every(Boolean)'); b.tap('.big'); [z.wait_for_function("__t.R.phase === 'play'") for z in (b, g, c)]
        # ---- everyone offline ----
        g.evaluate(OFF); c.evaluate(OFF); time.sleep(KEEP + 4); ok('while one person is still here, the table waits longer than the hour', b.evaluate("__t.R.phase === 'play' && __t.R.paused")); g.evaluate(ON); g.wait_for_function('!document.querySelector("#sheet[data-kind=off]:not([hidden])")', timeout=15000); ok('a friend who comes back late still has the seat', g.evaluate("__t.R?.phase === 'play' && __t.R.me === 1"))
        [z.evaluate(OFF) for z in (g, b)]; time.sleep(KEEP - 6); e = fam(4); e.wait_for_function("document.querySelector('#said').textContent.length > 4 && !document.querySelector('#home').classList.contains('busy')"); ok('before the hour is up, the match is kept: ' + said(e)[:16], e.evaluate('!__t.R')); time.sleep(10)
        [z.evaluate(ON) for z in (b, g, c)]; [z.wait_for_function("!__t.R && document.querySelector('#said').textContent.includes('散了')", timeout=20000) for z in (b, g, c)]; ok('after it, phones that wake up go to the front page: ' + said(b), b.is_visible('#joinLink') and '#' not in b.url and '#' not in g.url); b.wait_for_timeout(200); b.screenshot(path='/tmp/r4-released.png')
        e.tap('#joinLink'); e.wait_for_selector('.lob'); ok('and the next person finds an empty table', seats(e) == ['波叔', None, None, None]); ok('with a new QR code', scan(e).split('#')[1] != hash[1:])
        g.goto('about:blank'); g.goto(f'{URL}/?test=1{hash}'); g.tap('#joinLink'); g.wait_for_function("document.querySelector('#said').textContent.includes('QR Code')"); ok('so last time’s code no longer lets the friend in', g.evaluate('!__t.R'))
        ph.family = key; m = ph.read('matches')['matches']; ph.family = None; last = m[0]; ok(f"the match is in the record as unfinished, and does not count ({last['people']} people, {last['hands']} hand)", last['ended'] and not last['finished'] and not last['counts'] and last['people'] == 3)
        # ---- tables with a code ----
        x = go(f'#f.{key}'); x.wait_for_selector('[data-member]'); x.tap('[data-member="1"]'); x.tap('[data-a=open]'); x.wait_for_selector('.lob'); code = x.evaluate('__t.R.code'); ok('a table with a code: the QR code is just the code', scan(x) == f'{URL}/#{code}' and x.evaluate('__t.R.rec') and key not in x.url)
        x.reload(); x.wait_for_function('window.__t && __t.R'); ok('a reload comes back to it', x.evaluate('__t.R.code') == code); y = go(f'#{code}.{key}'); y.wait_for_selector('[data-member]'); y.tap('[data-member="2"]'); y.tap('#joinLink'); y.wait_for_selector('.lob'); ok('links from before today still work', seats(x)[1] == '芳姨')
        z = go('#' + code); z.fill('#name', '客人'); z.tap('#joinLink'); z.wait_for_selector('.lob'); ok('and a friend without the family list joins by name', seats(x)[2] == '客人'); [k.context.close() for k in (y, z)]; x.evaluate(OFF); time.sleep(KEEP + 6)
        w = go(''); w.fill('#name', '客人'); w.fill('#code', code); w.tap('[data-a=join]'); w.wait_for_function(f"document.querySelector('#said').textContent.includes('{code}')"); ok('an hour with nobody there: that table is gone too: ' + said(w)[:14], True); x.evaluate(ON); x.wait_for_function("!__t.R && document.querySelector('#said').textContent.includes('散了')", timeout=15000); ok('and its phone goes to the front page', True)
        # ---- the server stops and starts while everyone is away: the hour is counted from when they left ----
        def pair(): # two tables with a match on: one is left for the whole hour, one for part of it
            s = go(''); s.fill('#name', '阿何'); s.tap('[data-a=open]'); s.wait_for_selector('.lob'); s.tap('[data-a=fill]'); s.wait_for_function('__t.R.seats.every(Boolean)'); s.tap('.big'); s.wait_for_function("__t.R.phase === 'play'"); return s
        s, s2 = pair(), pair(); code, code2 = [k.evaluate('__t.R.code') for k in (s, s2)]; s.evaluate(OFF); left = time.time(); time.sleep(6); os.killpg(srv.pid, signal.SIGTERM); srv.wait(); srv = server(); s2.wait_for_function("document.querySelector('#sheet').hidden || document.querySelector('#sheet').dataset.kind !== 'off'", timeout=20000); time.sleep(max(0, left + KEEP + 5 - time.time()))
        def ask(c): w = go(''); w.fill('#name', '客人'); w.fill('#code', c); w.tap('[data-a=join]'); w.wait_for_function("document.querySelector('#said').textContent.length > 4 && !document.querySelector('#home').classList.contains('busy')"); return said(w)
        ok('left before a server restart: gone when its hour is up', '找不到' in ask(code)); ok('someone who came back after the restart keeps the match', s2.evaluate("__t.R?.phase") == 'play' and '坐滿' in ask(code2))
        ok('no page errors', not ph.errs); print(ph.errs or '')
finally: os.killpg(srv.pid, signal.SIGTERM)
print('PASS' if not bad else f'FAILED: {bad}'); sys.exit(bool(bad))
