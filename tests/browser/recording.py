# 記錄每一步: the one-time question in the waiting room, the switch in the ☰ menu during a match, and what everybody else is told, a friend who
# came by the QR code included. Starts its own server. Run: python3 tests/browser/recording.py
import subprocess, sys
from match import *
bad = []; subprocess.run(['rm', '-rf', '/tmp/hm-state']); srv = server(); code = open(os.path.join(ROOT, 'src/standin.js')).read().replace('../public/js/', '/js/'); HAND = PILOT.replace("{ c.hands++; return b.click(); }", "return;"); assert HAND != PILOT
def ok(what, good, more=''): print('ok  ' if good else 'FAIL', what, '' if good else more, flush=True); good or bad.append(what)
try:
    with sync_playwright() as p:
        ph = Phones(p, 780, 360); ph.make_family(); key = ph.family; ph.family = None
        def go(hash):
            c = ph.b.new_context(**ph.size); pg = c.new_page(); pg.on('pageerror', lambda e: ph.errs.append(str(e))); pg.route('**/test/standin.js', lambda r: r.fulfill(body=code, content_type='text/javascript')); pg.goto(f'{URL}/?test=1{hash}'); return pg
        ask = lambda x: x.locator('.rec.ask').count() == 1; rec = lambda x: x.inner_text('.rec'); on = lambda x: x.get_attribute('.rec [data-a=coach]', 'aria-checked') == 'true'
        a = go(f'#g.{key}.2'); a.wait_for_selector('.lob'); ok('芳姨 is asked in the waiting room', ask(a)); a.click('[data-a=recNo]'); a.wait_for_selector('.rec [data-a=coach]'); ok('不用了 leaves a plain switch, off', not ask(a) and not on(a)); a.reload(); a.wait_for_selector('.lob'); ok('and she is not asked again', not ask(a) and not on(a))
        b = go(f'#g.{key}.3'); b.wait_for_selector('.lob'); ok('阿傑 is asked too: once for each person', ask(b)); b.click('[data-a=recNo]')
        pas = a.evaluate('__t.R.pass'); room = a.evaluate("async k => (await import('/js/group.js')).roomOf(k)", key); f = go(f'#j.{room}.{pas}'); f.fill('#name', '小明'); f.click('#joinLink'); f.wait_for_selector('.lob'); ok('a friend by QR code is not asked and has no switch', not ask(f) and f.locator('[data-a=coach]').count() == 0)
        b.click('.rec [data-a=coach]'); f.wait_for_function("document.querySelector('.rec').textContent.includes('阿傑')"); ok('but is told when someone turns it on: ' + rec(f).split('\n')[-1], '四個人的牌' in rec(f)); b.click('.rec [data-a=coach]'); f.wait_for_function("!document.querySelector('.rec').textContent.includes('阿傑')")
        a.click('.big'); [x.wait_for_function("__t.R.phase === 'play'") for x in (a, b, f)]
        def line(x): x.evaluate("document.querySelector('#gear').click()"); x.wait_for_selector('#sheet .menu'); x.wait_for_timeout(150); s = x.locator('#sheet .menu p').last.inner_text(); n = x.locator('#sheet [data-a=coach]').count(); x.evaluate("document.querySelector('#sheet .go').click()"); return s, n
        ok('in a match: the menu has the switch, off', line(a) == ('由下一鋪開始，儲存每一步，供賽後檢討。', 1), line(a)); ok('the friend sees no switch', line(f)[1] == 0)
        a.evaluate("document.querySelector('#gear').click()"); a.click('#sheet [data-a=coach]'); a.wait_for_function('__t.R.seats[__t.R.me].coach'); a.screenshot(path='/tmp/rec-menu.png'); a.click('#sheet .go'); ok('turned on in the menu: from the next hand', line(a)[0] == '由下一鋪開始記錄：芳姨開了。' == line(b)[0] == line(f)[0], [line(x) for x in (a, b, f)]); ok('this hand is not being recorded', a.evaluate('__t.R.live') is None)
        [x.evaluate(HAND) for x in (a, b, f)]; over = lambda: [x.wait_for_selector('.res', timeout=90000) for x in (a, b, f)]; over(); [x.click('.res .go') for x in (a, b, f)]; [x.wait_for_selector('.res', state='detached', timeout=9000) for x in (a, b, f)]
        ok('the next hand is: ' + line(f)[0], line(a)[0] == line(b)[0] == line(f)[0] == '今鋪有記錄：芳姨開了。'); a.evaluate("document.querySelector('#gear').click()"); a.click('#sheet [data-a=coach]'); a.wait_for_function('!__t.R.seats[__t.R.me].coach'); a.click('#sheet .go'); ok('turned off: ' + line(f)[0], line(a)[0] == line(f)[0] == '今鋪仍有記錄，由下一鋪開始停止。')
        over(); [x.click('.res .go') for x in (a, b, f)]; [x.wait_for_selector('.res', state='detached', timeout=9000) for x in (a, b, f)]; ok('and then it stops', a.evaluate('__t.R.live') is None and line(a)[0] == '由下一鋪開始，儲存每一步，供賽後檢討。', line(a))
        over(); a.wait_for_timeout(500); ph.family = key; d = ph.read('size'); ok(f"kept: {d['hands']} hands, the moves of {d['coached']}", (d['hands'], d['coached']) == (3, 1), d); ok('no page errors', not ph.errs, ph.errs)
finally: stop(srv)
print('\nFAIL' if bad else '\nPASS'); sys.exit(1 if bad else 0)
