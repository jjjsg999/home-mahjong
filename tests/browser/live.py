# At normal speed, against a running server: upright phones, touch, stand-ins, the nudge, the clock, a full table, a taken-over seat, the host ending the game.
from phones import *
with sync_playwright() as p:
    ph = Phones(p, 393, 660); a = ph.new('阿何'); a.tap('[data-a=open]'); a.wait_for_selector('.lob'); code = a.evaluate('__t.R.code')
    b = ph.new('芳姨'); b.fill('#code', code.lower()); b.tap('[data-a=join]'); b.wait_for_selector('.lob'); print('joined by typing the code')
    b.tap('[data-sit="2"]'); b.wait_for_function('__t.R.me === 2'); b.tap('[data-sit="1"]'); b.wait_for_function('__t.R.me === 1'); print('seats swap')
    x = ph.new('陌生人'); x.fill('#code', 'QQQQ'); x.tap('[data-a=join]'); x.wait_for_function("document.querySelector('#said').textContent.includes('QQQQ')"); print('wrong code:', x.inner_text('#said'))
    a.tap('.big'); [z.wait_for_function("__t.R.phase === 'play'") for z in (a, b)]; a.wait_for_timeout(700); a.screenshot(path='/tmp/v1.png'); a.wait_for_timeout(2200)
    x.fill('#code', code); x.tap('[data-a=join]'); x.wait_for_function("document.querySelector('#said').textContent.length > 0 && !document.querySelector('#home').classList.contains('busy')"); print('a third person may take a computer\'s seat:', x.inner_text('.free').replace('\n', ' ')); x.tap('[data-a=cancel]')
    def play(z): # tap as a finger would
        z.evaluate("() => { const v = __t.R.v; if (!v.ask) return; if (!v.ask.throw) document.querySelector('.act.pass').click(); }"); 
        if z.evaluate('!!(__t.R.v.ask && __t.R.v.ask.throw)'): id = z.evaluate('__t.R.v.drawn ?? __t.R.v.seats[__t.R.me].hand.at(-1)'); z.tap(f'[data-tile="{id}"]'); z.wait_for_timeout(120); z.tap(f'[data-tile="{id}"]')
    for _ in range(120):
        if a.evaluate("__t.R.v.phase === 'turn' && __t.R.v.turn === 0") or a.evaluate("__t.R.v.phase === 'over'"): break
        play(b); a.wait_for_timeout(250); a.evaluate("() => { const v = __t.R.v; if (v.ask && !v.ask.throw) document.querySelector('.act.pass').click(); }")
    n = a.evaluate('__t.R.v.thrown.length'); b.wait_for_selector('.nudge', timeout=15000); b.screenshot(path='/tmp/v2.png'); b.tap('.nudge'); a.wait_for_selector('.shout'); a.wait_for_timeout(250); a.screenshot(path='/tmp/v3.png'); print('nudge:', a.inner_text('.shout'))
    play(a); a.wait_for_function(f'__t.R.v.turn !== 0 || __t.R.v.phase !== "turn"'); print('thrown by touch on an upright phone')
    b.context.close(); a.wait_for_selector('#sheet[data-kind=lost]:not([hidden])', timeout=12000); x.tap('#joinLink'); x.wait_for_selector('[data-take]'); print('dropped seat offered:', x.inner_text('#said').replace('\n', ' ')); x.screenshot(path='/tmp/v4.png'); x.tap('[data-take]'); x.wait_for_function("__t.R && __t.R.me === 1"); a.wait_for_function('!__t.R.paused'); print('a new phone took the seat and the table carried on')
    a.tap('#gear'); a.tap('#sheet [data-a=endGame]'); a.wait_for_timeout(150); a.tap('#sheet [data-a=endGame]'); [z.wait_for_selector('.fin') for z in (a, x)]; a.screenshot(path='/tmp/v5.png'); x.tap('.fin .go'); a.wait_for_selector('.lob'); print('host ended the game; back in the waiting room')
    a.tap('[data-set=clock][data-val="20"]'); a.wait_for_timeout(300); a.tap('.big'); a.wait_for_function("__t.R.phase === 'play'"); q = a.evaluate('__t.R.v.q'); a.wait_for_timeout(1000); a.wait_for_function('(__t.R.v.ask||0) || document.querySelector("#clock").hidden === false', timeout=30000)
    for _ in range(100):
        if a.evaluate('!!(__t.R.v.ask && __t.R.v.ask.throw)'): break
        a.wait_for_timeout(300); x.evaluate("() => { const v = __t.R.v, q = s => document.querySelector(s); if (v.ask && !v.ask.throw) q('.act.pass').click(); else if (v.ask) { const id = v.drawn ?? v.seats[1].hand[0]; q(`[data-tile=\"${id}\"]`).click(); q(`[data-tile=\"${id}\"]`)?.click(); } }"); a.evaluate("() => { const v = __t.R.v; if (v.ask && !v.ask.throw) document.querySelector('.act.pass').click(); }")
    q, d = a.evaluate('[__t.R.v.q, __t.R.v.drawn]'); a.wait_for_function(f'__t.R.v.q > {q}', timeout=24000); print('the clock threw the drawn tile:', d is None or a.evaluate(f'!(__t.R.v.seats[0].hand || []).includes({d})'))
    b2 = ph.new('重開', '#' + code[::-1]); b2.tap('#joinLink'); b2.wait_for_selector('.lob'); print('an old shared link opens a fresh table'); print('errors', ph.errs)
