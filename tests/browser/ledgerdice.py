# The dice of the 記帳簿, as a person uses them: what lies in the bowl is what the total says, and nothing in the ledger changes. Needs `npm run dev`.
import sys
from playwright.sync_api import sync_playwright
URL, OUT = 'http://127.0.0.1:8787', sys.argv[1] if len(sys.argv) > 1 else ''; errs = []
def ok(what, yes): print('ok  ' if yes else 'FAIL', what, flush=True); yes or errs.append(what)
SEEN = "(() => [...document.querySelectorAll('#dice .die')].map(d => { const r = d.getBoundingClientRect(), s = document.elementsFromPoint(r.left + r.width / 2, r.top + r.height / 2).find(e => e.closest('.side')).closest('.side'); return s.querySelectorAll('i').length; }))()"
with sync_playwright() as p:
    b = p.chromium.launch(); c = b.new_context(viewport={'width': 390, 'height': 760}, device_scale_factor=2, is_mobile=True, has_touch=True, locale='zh-HK'); pg = c.new_page(); pg.on('pageerror', lambda e: errs.append(str(e))); calls = []; pg.on('request', lambda r: '/api/' in r.url and calls.append(r.url))
    still = lambda: pg.wait_for_selector('#dice:not(.going) .sum strong'); told = lambda: [int(x) for x in pg.inner_text('.each3').split(' + ')]
    pg.goto(URL + '/ledger/'); pg.tap('[data-a=dice]'); pg.wait_for_timeout(450); ok('they roll first, and no total is shown yet', pg.inner_text('.sum') == '' and pg.locator('#dice.going').count() == 1); OUT and pg.screenshot(path=OUT + '/rolling.png'); still(); pg.wait_for_timeout(100); OUT and pg.screenshot(path=OUT + '/rolled.png')
    good, all_ = True, []
    for i in range(25):
        l = told(); all_.append(tuple(l)); good &= pg.evaluate(SEEN) == l and int(pg.inner_text('.sum strong')) == sum(l); pg.tap('#dice .main' if i % 2 else '.bowl'); still(); pg.wait_for_timeout(60)
    ok('25 throws: the sides that lie on top are the ones in the total', good); ok('and they differ', len(set(all_)) > 15)
    pg.go_back(); ok("the phone's back button takes them away", pg.locator('#dice').count() == 0 and pg.is_visible('.cover')); pg.tap('[data-a=new]'); pg.wait_for_selector('.setup')
    for i, n in enumerate('甲乙丙丁'): pg.locator('.setup input:not([name=rate]):not([type=range])').first.fill(n); pg.keyboard.press('Enter')
    pg.tap('[data-a=start]'); pg.wait_for_selector('.book'); pg.tap('.strip [data-a=dice]'); still(); before = pg.evaluate("JSON.stringify(Object.entries(localStorage))"); pg.tap('#dice .main'); still(); ok('a throw during a game saves nothing and asks the server nothing', before == pg.evaluate("JSON.stringify(Object.entries(localStorage))") and not calls); pg.keyboard.press('Escape'); pg.wait_for_selector('#dice', state='detached'); ok('back to the same game', pg.is_visible('.book') and not pg.evaluate("document.querySelector('#page').inert"))
    pg.go_forward(); pg.wait_for_timeout(300); ok('going forward does not leave a page that answers nothing', not pg.evaluate("document.querySelector('#page').inert") and pg.is_visible('.book'))
    pg.tap('.strip [data-a=dice]'); still(); pg.reload(); pg.wait_for_selector('.book'); ok('a reload comes back to the game', pg.locator('#dice').count() == 0); pg.tap('[data-a=won] >> nth=0'); pg.wait_for_selector('.pen.win'); pg.go_back(); pg.wait_for_timeout(200); ok('and its buttons work', pg.is_visible('.book') and pg.locator('.pen.win').count() == 0)
    pg.wait_for_function("navigator.serviceWorker.controller || navigator.serviceWorker.ready.then(r => r.active?.state === 'activated')"); pg.wait_for_timeout(600); c.set_offline(True); pg.reload(); pg.wait_for_selector('.book'); pg.tap('.strip [data-a=dice]'); still(); ok('without internet they still roll', len(told()) == 3); b.close()
print('all good' if not errs else errs); sys.exit(bool(errs))
