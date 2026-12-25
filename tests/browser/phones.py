# Four phones in one browser, against a running server (npm run dev).
import os
from playwright.sync_api import sync_playwright
URL = os.environ.get('URL', 'http://127.0.0.1:8787')
NAMES = ['阿何', '芳姨', '阿傑', '波叔']
class Phones:
    def __init__(self, p, w=780, h=360, touch=True, dpr=2, lang=None):
        self.b = p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'), args=['--no-sandbox']); self.size = dict(viewport={'width': w, 'height': h}, device_scale_factor=dpr, has_touch=touch, is_mobile=touch); self.errs = []; self.pages = []; self.lang = lang; self.family = None
    def new(self, name, hash='', **size):
        c = self.b.new_context(**{**self.size, **size}); pg = c.new_page(); pg.on('pageerror', lambda e: self.errs.append(f'{name}: {e}')); pg.on('console', lambda m: m.type == 'error' and 'WebSocket' not in m.text and 'ERR_' not in m.text and self.errs.append(f'{name}: {m.text}'))
        if self.lang: pg.add_init_script(f"localStorage.setItem('hjw-lang','{self.lang}')")
        if self.family: hash = (hash or '#f') + ('' if '.' in hash else '.' + self.family)
        pg.goto(f'{URL}/?test=1{hash}')
        if self.family: pg.click(f'[data-member]:text-is("{name}")')
        else: pg.fill('#name', name)
        self.pages.append(pg); return pg
    def make_family(self, names=NAMES):
        pg = self.b.new_page(); pg.goto(URL); self.family = pg.evaluate("n => fetch('/api/family', { method: 'POST', body: JSON.stringify({ names: n }) }).then(r => r.json())", names)['key']; pg.close()
    def read(self, what):
        pg = self.b.new_page(); pg.goto(URL); d = pg.evaluate("([w, k]) => fetch('/api/family/' + w, { headers: { 'X-Family': k } }).then(r => r.json())", [what, self.family]); pg.close(); return d
    def table(self, n=4):
        a = self.new(NAMES[0]); a.click('[data-a=open]'); a.wait_for_selector('.lob'); self.code = a.evaluate('__t.R.code')
        for i in range(1, n): pg = self.new(NAMES[i], '#' + self.code); pg.click('#joinLink'); pg.wait_for_selector('.lob')
        return self.pages
    def start(self, full=True, **set): # full: wait for four people; otherwise computers take the empty seats
        a = self.pages[0]; a.wait_for_function('__t.R.seats.every(s => s && s.here)' if full else '__t.R.seats.every(s => !s || s.here)')
        for k, v in set.items(): a.click(f'[data-set={k}][data-val="{v}"]')
        a.wait_for_timeout(200); a.click('.big')
        for pg in self.pages: pg.wait_for_function("__t.R.phase === 'play'")
