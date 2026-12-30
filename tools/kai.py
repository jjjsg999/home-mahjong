# Adds characters to public/fonts/kai.woff2, the brush-like font of titles, buttons and tags. Run it after adding Chinese that is shown in that font.
#   npm pack @fontsource/lxgw-wenkai-tc && tar xf fontsource-lxgw-wenkai-tc-*.tgz     (the bold LXGW WenKai TC, under the Open Font License)
#   python3 tools/kai.py package/files "the new words"                          needs: pip install fonttools brotli
# With no words it takes the headings of 賽後檢討 from text.js. Characters that the font already has are left alone.
import glob, os, subprocess, sys, tempfile
from fontTools import merge, subset
from fontTools.ttLib import TTFont
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); KAI = os.path.join(ROOT, 'public/fonts/kai.woff2')
HEADS = """import('./public/js/text.js').then(({ T }) => { const r = T.zh.r, h = r.hab, x = ['名'], l = [r.title, r.lessons, r.acc, r.best, r.worst, r.bestWin, r.trend, r.luck, r.stats, r.most, r.compare, r.working, r.noneMe('名'), r.none('名'), ...Object.values(r.lab), r.two, r.whyT, r.endT, h.mine, h.of('名'), h.far, h.same(4, 3), h.same(3, 3), h.noSame(1), h.noSame(0), h.each, h.vs, h.others, r.tilesOf('名'), r.self, T.zh.b.faan(8), ...T.zh.bots, '0123456789']; process.stdout.write(l.join('')); })"""
def main():
    words = sys.argv[2] if len(sys.argv) > 2 else subprocess.run(['node', '-e', HEADS], cwd=ROOT, capture_output=True, text=True, check=True).stdout
    old = TTFont(KAI); had = set(old.getBestCmap()); need = {ord(c) for c in words if not c.isspace()} - had; parts, left = [], set(need); print(len(had), 'characters now; new:', ''.join(map(chr, sorted(need))))
    if not need: return
    with tempfile.TemporaryDirectory() as d:
        o = subset.Options(); o.layout_features = []; o.hinting = False; o.name_IDs = []; o.drop_tables += ['GSUB', 'GPOS', 'GDEF', 'vhea', 'vmtx', 'VORG', 'BASE']; o.notdef_outline = True
        def save(f, codes, name): s = subset.Subsetter(o); s.populate(unicodes=codes); s.subset(f); f.flavor = None; p = os.path.join(d, name); f.save(p); parts.append(p)
        save(old, had, '0.ttf')
        for i, p in enumerate(sorted(glob.glob(os.path.join(sys.argv[1], '*-700-normal*.woff2')))):
            f = TTFont(p); here = set(f.getBestCmap()) & left
            if here: save(f, here, f'{i + 1}.ttf'); left -= here
        new = merge.Merger().merge(parts); new.flavor = 'woff2'; new.save(KAI)
    print('not found:', ''.join(map(chr, sorted(left))) or 'none', '| now', len(TTFont(KAI).getBestCmap()), 'characters,', os.path.getsize(KAI) // 1024, 'KB')
main()
