# The clean-up and the spreadsheet on a real server: a recorded match is played and reviewed, its results are downloaded, and when the record is
# nearly full the next match clears its moves by itself, and nothing else.
# Starts its own server. Run: python3 tests/browser/spacelive.py [folder for pictures]
import glob, io, json, sqlite3, subprocess, sys
from match import *
import openpyxl # pip install openpyxl
OUT = sys.argv[1] if len(sys.argv) > 1 else None; bad = []; DAY = 86400000
def ok(what, good, more=''): print('ok  ' if good else 'FAIL', what, '' if good else more, flush=True); good or bad.append(what)
def serve(limit=None):
    if not limit: return server()
    was, subprocess.Popen = subprocess.Popen, (lambda a, **k: was([*a, '--var', f'RECORD_LIMIT:{limit}'], **k))
    try: return server()
    finally: subprocess.Popen = was
subprocess.run(['rm', '-rf', '/tmp/hm-state']); srv = serve(); code = open(os.path.join(ROOT, 'src/standin.js')).read().replace('../public/js/', '/js/')
def play(ph, a, again=False):
    if again: a.click('[data-a=again]'); [x.wait_for_selector('.lob') for x in ph.pages]
    ph.start(full=False); again or [pilot(x) for x in ph.pages]; [x.evaluate('window.__go = true') for x in ph.pages]; [x.wait_for_function("__t.R.phase === 'end'", timeout=300000) for x in ph.pages]; a.wait_for_selector('.rvc .cs', timeout=240000); a.wait_for_timeout(600); return a.evaluate('__t.R.last.id')
def check(data, board, lang):
    w = openpyxl.load_workbook(io.BytesIO(data)); r, m, h = w.worksheets; rows = lambda s: [[c.value for c in x] for x in s.iter_rows(min_row=2)]; want = {}
    for x in board['matches']:
        for p in x['results']: want[p['name']] = want.get(p['name'], 0) + (p['pts'] if x['counts'] else 0)
    ok(f'the spreadsheet ({lang}: {", ".join(w.sheetnames)}) agrees with 雀王榜', {x[1]: x[7] for x in rows(r)} == want and len({x[0] for x in rows(m)}) == len(board['matches']) and len(rows(h)) == sum(x['hands'] for x in board['matches']) and all(x[13] + x[15] + x[17] + x[19] == 0 for x in rows(h)), [rows(r), want])
try:
    with sync_playwright() as p:
        ph = Phones(p, 780, 360); new = ph.new
        def prepared(name, hash='', **k): pg = new(name, hash, **k); pg.route('**/test/standin.js', lambda r: r.fulfill(body=code, content_type='text/javascript')); return pg
        ph.new = prepared; ph.make_family(); key = ph.family; a = ph.new(NAMES[0]); a.click('[data-a=open]'); a.wait_for_selector('.lob'); b = ph.new(NAMES[1], '#' + a.evaluate('__t.R.code')); b.click('#joinLink'); b.wait_for_selector('.lob'); a.click('[data-a=recYes]'); b.click('[data-a=recNo]'); a.wait_for_function('__t.R.seats[__t.R.me].coach')
        one = play(ph, a); before = ph.read('board'); size = ph.read('size'); full = ph.read('review/' + one); ok('the first match was recorded and reviewed', all(h['full'] for h in full['list']) and list(full['reviews']) == ['0'] and size['limit'] == 1e9 and not before['space']['tell'], size)
        # a computer downloads the file, a phone hands it to its own sharing sheet
        c = ph.b.new_context(viewport={'width': 1280, 'height': 760}, accept_downloads=True); d = c.new_page(); d.on('pageerror', lambda e: ph.errs.append('d: ' + str(e))); d.goto(f'{URL}/?test=1#f.{key}'); d.click('#king'); d.wait_for_selector('#over .dlx')
        with d.expect_download() as f: d.click('#over [data-b=sheet]')
        ok('its name: ' + f.value.suggested_filename, f.value.suggested_filename.startswith('何家雀王大賽 20') and f.value.suggested_filename.endswith('.xlsx')); check(open(f.value.path(), 'rb').read(), before, 'zh'); ok('the button is ready for another time', d.inner_text('#over [data-b=sheet]') == '下載成績（Excel）'); c.close()
        q = ph.b.new_context(viewport={'width': 390, 'height': 760}, has_touch=True, is_mobile=True); s = q.new_page(); s.on('pageerror', lambda e: ph.errs.append('s: ' + str(e))); s.add_init_script("localStorage.setItem('hjw-lang', 'en'); window.__got = []; let slow = true; navigator.canShare = x => !!x.files; navigator.share = async x => { if (slow) { slow = false; throw new DOMException('too late', 'NotAllowedError'); } const f = x.files[0]; __got.push([f.name, f.type, [...new Uint8Array(await f.arrayBuffer())]]); };"); s.goto(f'{URL}/?test=1#f.{key}'); s.click(f'[data-member]:text-is("{NAMES[0]}")'); s.click('[data-a=settings]'); s.wait_for_selector('.set .bar'); s.click('.set [data-a=sheet]')
        s.wait_for_selector('.set [data-a=sheet]:text-is("Save the file")'); ok('if the file took too long to make, the button hands it over at the next tap', s.evaluate('__got.length') == 0); s.click('.set [data-a=sheet]'); s.wait_for_function('__got.length === 1'); n, kind, data = s.evaluate('__got[0]'); ok('the phone shares ' + n, n.startswith('Family Mahjong Championship 20') and 'spreadsheetml' in kind); check(bytes(data), before, 'en'); ok('and then it is ready for another time', s.inner_text('.set [data-a=sheet]') == 'Download results (Excel)'); OUT and s.screenshot(path=f'{OUT}/space-settings.png')
        # three days later the record is nearly full: 85% of its room
        a.wait_for_timeout(500); stop(srv); path = next(f for f in glob.glob('/tmp/hm-state/**/*.sqlite', recursive=True) if sqlite3.connect(f).execute("SELECT COUNT(*) FROM sqlite_master WHERE name = 'member'").fetchone()[0]); db = sqlite3.connect(path); db.execute('UPDATE match SET at = at - ?, ended = ended - ?', (3 * DAY, 3 * DAY)); db.execute('UPDATE used SET at = at - ?', (3 * DAY,)); db.execute("DELETE FROM digest"); db.commit(); db.close(); srv = serve(int(size['bytes'] / .85))
        [x.wait_for_function("__t.net.ws?.readyState === 1 && __t.R?.phase === 'end'", timeout=60000) for x in ph.pages]; s.reload(); s.wait_for_selector('#king b'); s.click('#king'); s.wait_for_selector('#over .spc'); ok('the app says so: ' + s.inner_text('#over .spc')[:60], '%' in s.inner_text('#over .spc')); OUT and s.screenshot(path=f'{OUT}/space-tell.png'); old = ph.read('board'); ok('nothing has been cleared yet', all(h['full'] for h in ph.read('review/' + one)['list']))
        # that reading was a use: it is three days ago again
        stop(srv); db = sqlite3.connect(path); db.execute('UPDATE used SET at = at - ?', (3 * DAY,)); db.commit(); db.close(); srv = serve(int(size['bytes'] / .85)); [x.wait_for_function("__t.net.ws?.readyState === 1 && __t.R?.phase === 'end'", timeout=60000) for x in ph.pages]
        two = play(ph, a, True); x = ph.read('review/' + one); y = ph.read('review/' + two); now = ph.read('board'); z = ph.read('size')
        ok('after the next match, the moves of the old one are gone', all(not h['full'] and h['was'] for h in x['list']) and z['cleared'] == 1, z); ok('its review and its results are not', x['reviews'] == full['reviews'] and [m for m in now['matches'] if m['id'] == one] == [m for m in old['matches'] if m['id'] == one] and [{k: v for k, v in h.items() if k != 'was'} for h in x['list']] == [{**h, 'full': None} for h in full['list']]); ok('the match that has just ended keeps everything', all(h['full'] for h in y['list']) and '0' in y['reviews'])
        s.goto(f'{URL}/?test=1#f.{key}'); s.reload(); s.click('#king'); s.wait_for_selector('#over .ms'); s.click(f'#over [data-b="game:{one}"]'); s.click('#over [data-b^="review:"]'); s.wait_for_selector('#over .ls'); t = s.inner_text('#over .bd'); ok('its review still opens, and says why there is no replay', 'cleared to make room' in t and not s.locator('#over [data-b^=replay]').count()); OUT and s.screenshot(path=f'{OUT}/space-review.png', full_page=False)
        ok('the replay of the new one works', a.evaluate("document.querySelector('.rvc') !== null")); ok('no page errors', not ph.errs, ph.errs)
finally: stop(srv)
print('\nFAIL ' + '; '.join(bad) if bad else '\nPASS'); sys.exit(1 if bad else 0)
