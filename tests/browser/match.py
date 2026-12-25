# Whole matches by four phones that tap the real screens, while phones reload and drop and the server restarts.
# Starts its own server. Run: python3 tests/browser/match.py
import json, os, random, signal, subprocess, sys, time, urllib.request
PORT = 8799; os.environ['URL'] = f'http://127.0.0.1:{PORT}'
from phones import *
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
def server():
    p = subprocess.Popen(['npx', 'wrangler', 'dev', '--port', str(PORT), '--ip', '127.0.0.1', '--var', 'TEST_PACE:0.05', '--persist-to', '/tmp/hm-state'], cwd=ROOT, env={**os.environ, 'WRANGLER_SEND_METRICS': 'false', 'WRANGLER_HIDE_BANNER': 'true'}, stdout=open('/tmp/hm-server.log', 'a'), stderr=subprocess.STDOUT, start_new_session=True)
    for _ in range(60):
        time.sleep(.5)
        try: urllib.request.urlopen(URL, timeout=2); return p
        except Exception: pass
    raise SystemExit('the server did not start')
def stop(p): os.killpg(p.pid, signal.SIGTERM); p.wait()
PILOT = """async () => { const { standIn } = await import('/test/standin.js'), { kindOf } = await import('/js/rules.js'); const q = s => document.querySelector(s), c = window.__c = { taps: 0, claims: 0, wins: 0, hands: 0, picks: 0, missing: [] }; window.__go = true; let was = '';
  setInterval(() => { const R = __t.R; if (!window.__go || !R || R.phase !== 'play') return; let b; if (b = q('.res .go:not(:disabled)')) { c.hands++; return b.click(); } if (!q('#sheet').hidden) return; if (b = q('.opt')) { c.picks++; return b.click(); }
    const v = R.v, a = v.ask && standIn(v), key = v.q + JSON.stringify(a); if (!a || key === was || !q('#acts,#hand')) return; c.taps++;
    if (a.t === 'throw') { q(`[data-tile="${a.id}"]`)?.click(); q(`[data-tile="${a.id}"]`)?.click(); } else { const el = q('.act.' + a.t); if (!el) { c.missing.push([a.t, v.q]); return; } if (a.t !== 'pass') c.claims++; if (a.t === 'win') c.wins++; el.click(); if (q('.opt')) return; } was = key; }, 25); }"""
def pilot(pg): pg.evaluate(PILOT)
def main():
    subprocess.run(['rm', '-rf', '/tmp/hm-state']); srv = server(); code = open(os.path.join(ROOT, 'src/standin.js')).read().replace('../public/js/', '/js/'); rnd = random.Random(5); ok = True
    with sync_playwright() as p:
        ph = Phones(p, 780, 360, dpr=1); new = ph.new
        def prepared(name, hash='', **k): pg = new(name, hash, **k); pg.route('**/test/standin.js', lambda r: r.fulfill(body=code, content_type='text/javascript')); return pg
        ph.new = prepared; ph.make_family(); pp = ph.table(); pp[1].click('.lob [data-a=settings]'); pp[1].click('#over [data-a=coach]'); pp[1].wait_for_function('__t.R.seats[1].coach'); pp[1].click('#over [data-a=close]'); ph.start(cap=13); [pilot(x) for x in pp]; t0 = time.time(); did = dict(reload=0, offline=0, restart=0); step = 0; next_at = 4
        while pp[0].evaluate('__t.R?.phase') != 'end' and time.time() - t0 < 420:
            pp[0].wait_for_timeout(300)
            if time.time() - t0 > next_at and pp[0].evaluate("__t.R?.v?.phase") in ('turn', 'claim', 'beat'):
                kind = ['reload', 'offline', 'restart', 'reload', 'offline'][step % 5]; step += 1; i = rnd.randrange(4); x = pp[i]
                if kind == 'reload': before = x.evaluate('[__t.R.me, __t.R.code]'); x.reload(); x.wait_for_function('__t?.R?.phase', timeout=15000); assert x.evaluate('[__t.R.me, __t.R.code]') == before; pilot(x)
                if kind == 'offline':
                    x.evaluate("() => { const W = WebSocket; window.WebSocket = class { constructor() { this.readyState = 3; setTimeout(() => this.onclose?.(), 20); } close() {} send() {} }; window.__W = W; __t.net.ws.close(); }"); y = pp[(i + 1) % 4]
                    
                    # either the table stops, or the hand had just ended and the results say who is missing
                    try: y.wait_for_selector('#sheet[data-kind=lost]:not([hidden]), #sheet:not([hidden]) .off', timeout=15000)
                    except Exception: print('nobody was told; phases', [z.evaluate("[__t.R.phase, __t.R.v?.phase, __t.R.paused, __t.R.seats.map(s => [s.here, s.lost]).join(' '), document.querySelector('#sheet').dataset.kind, __t.net.ws?.readyState]") for z in pp], 'dropped', i, flush=True); raise
                    q = y.evaluate('__t.R.v.q'); y.wait_for_timeout(1500); assert y.evaluate('__t.R.v.q') == q, 'the table moved while someone was missing'
                    if did['offline'] == 0: y.screenshot(path='/tmp/m-lost.png'); x.screenshot(path='/tmp/m-off.png')
                    x.evaluate('() => { window.WebSocket = window.__W; }'); y.wait_for_function('!__t.R.paused', timeout=15000)
                if kind == 'restart': [z.evaluate('window.__go = false') for z in pp]; pp[0].wait_for_timeout(900); s = pp[0].evaluate('JSON.stringify([__t.R.v.scores, __t.R.v.thrown, __t.R.v.hand])'); stop(srv); time.sleep(1.5); srv = server(); [z.wait_for_function('!document.querySelector("#sheet[data-kind=off]") && !__t.R.paused', timeout=40000) for z in pp]; now = pp[0].evaluate('JSON.stringify([__t.R.v.scores, __t.R.v.thrown, __t.R.v.hand])'); assert now == s, 'the restart changed the table'; [z.evaluate('window.__go = true') for z in pp]
                did[kind] += 1; next_at = time.time() - t0 + rnd.uniform(3, 9)
        pp[0].wait_for_timeout(500); ends = [x.evaluate('[__t.R.phase, __t.R.v.scores]') for x in pp]; print('disruptions', did, 'seconds', round(time.time() - t0)); print('ends', ends[0]); [print(NAMES[i], x.evaluate('window.__c')) for i, x in enumerate(pp)]
        rec = ph.read('everything'); open('/tmp/hm-record.json', 'w').write(json.dumps(rec)); r = subprocess.run(['node', os.path.join(ROOT, 'tests/browser/check-record.mjs'), '/tmp/hm-record.json'], capture_output=True, text=True); print('record:', (r.stdout + r.stderr).strip()[-600:])
        ok = r.returncode == 0 and rec['matches'][0]['scores'] == ends[0][1] and all(e == ends[0] for e in ends) and ends[0][0] == 'end' and sum(ends[0][1]) == 8000 and not ph.errs; print('errors', ph.errs)
        pp[0].screenshot(path='/tmp/m-end.png'); pp[2].click('.fin .go'); [x.wait_for_selector('.lob') for x in pp]; print('back in the waiting room, same seats:', [x.evaluate('__t.R.me') for x in pp])
    stop(srv); print('PASS' if ok else 'FAIL'); sys.exit(0 if ok else 1)
if __name__ == "__main__": main()
