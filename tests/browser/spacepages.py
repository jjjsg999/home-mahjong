# Room for the record (docs/SPACE.md) and the spreadsheet, on every kind of screen: the storage part of 個人設定, the word on 雀王榜, the download,
# and what a match shows once its moves have been cleared. Needs npm run dev.
# Run: python3 tests/browser/spacepages.py [folder for pictures] [a word in the screen's name, or ""] [1/2 or 2/2]
import copy, io, zipfile
import reviewpages as V
from reviewpages import *
SEASON = B.FIX; GONE = copy.deepcopy(FIX)
for m in GONE['review'].values():
    for h in m['list']:
        if h.get('full'): h['was'] = h['full'].get('coach', []); h['full'] = None
del GONE['review']['match0000401']['reviews']['0'] # cleared before anybody had opened its review
GONE['board']['space'] = {'used': 78, 'tell': True}
SIZE = {'bytes': 412_000, 'limit': 1_000_000_000, 'matches': 14, 'hands': 86, 'coached': 40, 'full': 88_000, 'cleared': 0, 'tell': False}; FULL = {**SIZE, 'bytes': 781_000_000, 'matches': 31204, 'hands': 187_224, 'coached': 99_120, 'full': 412_000_000, 'cleared': 4180, 'tell': True}
SETTINGS = r"""() => { const el = document.querySelector('.set'), bad = [], W = innerWidth; for (const e of el.querySelectorAll('button, p, h3, strong, .bar')) { const r = e.getBoundingClientRect(); if (r.left < -1 || r.right > W + 1) bad.push('off the side: ' + e.textContent.slice(0, 14)); if (e.tagName === 'BUTTON' && r.height < 35.5) bad.push('a low button: ' + e.textContent); if (e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).display !== 'inline') bad.push('cut off: ' + e.textContent.slice(0, 14)); }
  const b = el.querySelector('.body'); if (b.scrollHeight > b.clientHeight + 1 && getComputedStyle(b).overflowY !== 'auto') bad.push('cannot be scrolled'); return bad; }"""
def main():
    fails = 0; M1 = 'match0000401'
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'), args=['--no-sandbox']); errs = []
        for name, w, h in DEVICES:
            if ONLY.lower() not in name.lower(): continue
            for lang in ('zh', 'en'):
                bad = []
                def fresh(fix): c = b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=2, has_touch=True, is_mobile=w < 1300, accept_downloads=True); pg = c.new_page(); pg.on('pageerror', lambda e: errs.append(str(e))); pg.add_init_script(f"localStorage.setItem('hjw-lang','{lang}')"); serve(pg, fix); pg.goto(URL + '/?test=1#f.abcdefghij12'); pg.wait_for_selector('#king b'); pg.click('[data-member="1"]'); return pg
                shot = lambda k: OUT and pg.screenshot(path=f"{OUT}/{name.replace(' ', '-')}-{lang}-{k}.png")
                def look(k): pg.wait_for_timeout(70); bad.extend((k, x) for x in pg.evaluate(MORE, None) + pg.evaluate(B.CHECK, None)); shot(k)
                for k, size in (('settings', SIZE), ('settings-full', FULL)):
                    pg = fresh({**FIX, 'size': size}); pg.click('[data-a=settings]'); pg.wait_for_selector('.bar'); el = pg.locator('.set [data-a=sheet]'); el.scroll_into_view_if_needed(); pg.wait_for_timeout(60); bad += [(k, x) for x in pg.evaluate(SETTINGS)]; shot(k); t = pg.inner_text('.set'); ok = '412 KB / 1 GB' in t if k == 'settings' else '781 MB / 1 GB' in t and '78%' in t; bad += [] if ok else [(k, 'the numbers are wrong: ' + t[-300:])]; pg.context.close()
                # the ranking, with the word about room and the download
                pg = fresh(GONE); pg.click('#king'); pg.wait_for_selector('#over .spc'); pg.evaluate('document.fonts.ready'); pg.locator('#over .spc').scroll_into_view_if_needed(); look('board'); pg.locator('#over .dlx').scroll_into_view_if_needed(); look('board-end')
                # cleared matches: with their reviews, and one that nobody had reviewed
                pg.click(f'[data-b="game:{V.M}"]'); pg.wait_for_selector('.hands'); pg.click(f'[data-b="review:{V.M}."]'); pg.wait_for_selector('#over .ls'); look('person'); no = lambda k: bad.extend([(k, 'there is still a way to the replay')] if pg.locator('#over [data-b^=replay]').count() else []); no('person'); pg.locator('#over .bts').scroll_into_view_if_needed(); shot('person-end')
                pg.click('#over .mv1'); pg.wait_for_selector('#over .ways'); look('move'); no('move'); pg.go_back(); pg.wait_for_selector('#over .ls'); pg.click('#over [data-b="who:all"]'); pg.wait_for_selector('#over .cp'); look('table'); no('table'); bad += [('table', 'still says that it is working')] if pg.locator('#over .jb').count() else []; pg.click('#over [data-b="who:one"]'); pg.wait_for_selector('#over .ls'); pg.click('#over [data-b="habits:1"]'); pg.wait_for_selector('#over .hb1'); look('habits')
                [pg.go_back() for _ in range(3)]; pg.wait_for_selector('#over .howto'); pg.click('[data-b="all"]') if pg.locator('[data-b="all"]').count() else None; pg.click(f'[data-b="game:{M1}"]'); pg.wait_for_selector('.hands'); pg.click(f'[data-b="review:{M1}."]'); pg.wait_for_selector('#over .pp'); look('none'); no('none'); bad += [('none', 'it tries to work out what is gone')] if pg.locator('#over .jb').count() else []; pg.click('#over [data-b="who:all"]'); look('none-table'); pg.context.close()
                fails += bool(bad); print(f'{name:22} {w}x{h} {lang} |', 'fine' if not bad else '\n      ' + '\n      '.join(f'{k}: {x}' for k, x in bad[:24]), flush=True)
        print('errors', errs); b.close()
    return 1 if fails or errs else 0
if __name__ == '__main__': sys.exit(main())
