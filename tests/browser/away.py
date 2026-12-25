# A phone that is locked or switched to another app, against a running server: the page is told it is hidden, then frozen, as a phone does.
from phones import *
HIDE = "h => { Object.defineProperty(document, 'hidden', { value: h, configurable: true }); Object.defineProperty(document, 'visibilityState', { value: h ? 'hidden' : 'visible', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }"
with sync_playwright() as p:
    ph = Phones(p, 393, 660); a, b = ph.table(2); a.tap('[data-a=fill]'); ph.start(); a.wait_for_timeout(1500); cdp = a.context.new_cdp_session(a)
    for label, secs in (('a glance at another app, 2 s', 2), ('locked for 10 s', 10), ('locked for 40 s, long enough for the line to be dropped', 40)):
        mine = a.evaluate('__t.R.v.seats[__t.R.me].hand'); a.evaluate(HIDE, True); a.wait_for_timeout(150); cdp.send('Page.setWebLifecycleState', {'state': 'frozen'})
        if secs > 5: b.wait_for_selector('#sheet[data-kind=lost]:not([hidden])', timeout=9000); q = b.evaluate('__t.R.v.q'); b.wait_for_timeout((secs - 4) * 1000); assert b.evaluate('[__t.R.v.q, __t.R.paused]') == [q, True], 'the table moved'; seen = b.inner_text('#sheet h2')
        else: b.wait_for_timeout(secs * 1000); assert not b.evaluate('__t.R.paused'); seen = 'nobody noticed'
        cdp.send('Page.setWebLifecycleState', {'state': 'active'}); a.evaluate(HIDE, False); t = b.evaluate("async () => { const t = Date.now(); while (__t.R.paused || !__t.R.seats[0].here) { if (Date.now() - t > 15000) throw new Error('did not come back'); await new Promise(r => setTimeout(r, 50)); } return Date.now() - t; }")
        a.wait_for_function("!document.querySelector('#sheet[data-kind=off]:not([hidden])') && !__t.R.paused"); now = a.evaluate('__t.R.v.seats[__t.R.me].hand'); new = set(now) - set(mine); assert a.evaluate('__t.R.me') == 0 and set(mine) <= set(now) and (len(new) == 0 if secs > 5 else len(new) <= 1), (mine, now); print(f'{label}: others saw "{seen}"; back in {t} ms; same seat, all {len(mine)} tiles kept, {len(new)} newly drawn')
    print('errors', ph.errs)
