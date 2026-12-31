// The results as a real spreadsheet (.xlsx), made on the phone: the ranking, the matches (one line for each person in each) and every hand.
// It holds what the pages of 雀王榜 show and nothing more: no moves and no hidden tiles. No page code here, so Node can test it.
import { standings } from './board.js';
import { seated } from './judge.js';
import { T, F } from './text.js';

// ---------- what is in it ----------
// The styles of a column, by their place in <cellXfs> below.
export const S = { text: 0, head: 1, middle: 8, date: 2, time: 3, signed: 4, part: 5, one: 6, int: 7 };
// Excel counts days from the end of 1899, by the clock of the phone that is looking.
const minutes = at => Math.round(at / 60000) - new Date(at).getTimezoneOffset(), day = at => Math.floor(minutes(at) / 1440) + 25569, clock = at => (minutes(at) % 1440 + 1440) % 1440 / 1440;
// board, people: as the server sends them. matches: all of them, the first one first. Returns [{ name, cols: [[heading, width, style]], rows }].
export function tables({ board, people, matches }, lang) {
  const t = T[lang], x = t.x, zh = lang === 'zh', h = x.cols, names = new Map(board.names.map(n => [n.id, n.name])), nameOf = r => (r.m && names.get(r.m)) || r.name, st = standings(board), div = (a, b) => b ? a / b : null;
  const rank = (p, guest) => { const q = people[p.key]; return [guest ? x.guest : p.rank, p.name, ...p.g, p.m, p.pts, ...(q ? [q.hands, q.wins, div(q.wins, q.hands), q.self, q.threw, div(q.threw, q.hands), div(q.faan, q.wins)] : Array(7).fill(null))]; };
  const state = m => m.finished ? x.done : m.on ? x.on : m.saved ? x.saved : x.cut, lines = [], hands = [];
  matches.forEach((m, i) => {
    const no = i + 1, who = d => j => { const w = seated(m, d), r = w[j] >= 0 && m.results.find(r => r.n === w[j]); return r ? nameOf(r) : w[j] >= 0 && m.seats[j].name ? m.seats[j].name : t.bots[d.bot?.[j] || w.slice(0, j + 1).filter(v => v < 0).length || 1]; }, left = -m.results.reduce((n, r) => n + r.pts, 0);
    const row = (name, place, pts, played) => lines.push([no, day(m.at), clock(m.at), m.ended === null ? null : clock(m.ended), state(m), m.counts ? x.yes : x.no, name, place, pts, played, m.cap]);
    for (const r of [...m.results].sort((a, b) => (a.place || 9) - (b.place || 9) || b.pts - a.pts)) row(nameOf(r), r.place, r.pts, r.played); if (left || m.results.length < 4) row(t.computers, null, left, null); // what the computers won or lost, so that a match adds up to nothing
    for (const d of m.list) { const w = who(d), r = d.result, won = r && !r.draw, pay = won ? r.pay : [0, 0, 0, 0];
      hands.push([no, day(m.at), d.n, t.winds[d.round], w(d.dealer), !r ? x.cut : r.draw ? x.draw : r.self ? x.self : x.threw, won ? w(r.winner) : null, won && !r.self ? w(r.from) : null, won ? r.raw ?? r.faan : null, won ? r.faan : null, won ? r.lines.map(([k, n]) => (F[k]?.[zh ? 1 : 0] ?? k) + (n ? ' ' + n : '')).join(zh ? '、' : ', ') : null, won && r.liable !== null && r.liable !== undefined ? w(r.liable) : null, ...[0, 1, 2, 3].flatMap(j => [w(j), r ? pay[j] : null])]); }
  });
  const I = S.int, D = S.date, C = S.time, G = S.signed, P = S.part, put = (heads, look) => heads.map((n, i) => [n, ...look[i]]);
  return [
    { name: x.ranking, cols: put(h.ranking, [[7, I], [16], [8, I], [8, I], [8, I], [8, I], [9, I], [11, G], [9, I], [9, I], [9, P], [11, I], [17, I], [10, P], [13, S.one]]), rows: [...st.family.map(p => rank(p)), ...st.guests.map(p => rank(p, true))] },
    { name: x.matches, cols: put(h.matches, [[9, I], [13, D], [9, C], [9, C], [14], [14], [16], [8, I], [11, G], [13, I], [9, I]]), rows: lines },
    { name: x.hands, cols: put(h.hands, [[9, I], [13, D], [8, I], [9], [16], [12], [16], [16], [9, I], [11, I], [36], [14], ...[1, 2, 3, 4].flatMap(() => [[16], [11, G]])]), rows: hands }];
}

// ---------- the file ----------
const esc = v => String(v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'), XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', NS = 'http://schemas.openxmlformats.org/';
const col = i => (i > 25 ? String.fromCharCode(64 + Math.floor(i / 26)) : '') + String.fromCharCode(65 + i % 26);
export async function xlsx(sheets, font = 'Calibri') {
  const words = new Map(); let used = 0; const word = v => { used++; if (!words.has(v)) words.set(v, words.size); return words.get(v); }; // every text is kept once
  const cell = (v, c, r, s) => v === null || v === undefined || v === '' ? '' : typeof v === 'number' ? `<c r="${col(c)}${r}" s="${s}"><v>${v}</v></c>` : `<c r="${col(c)}${r}" s="${s === S.head || s === S.middle ? s : 0}" t="s"><v>${word(v)}</v></c>`; // a name that begins with = stays a text, never a formula
  const pages = sheets.map(({ cols, rows }) => { const end = `${col(cols.length - 1)}${rows.length + 1}`; return `${XML}<worksheet xmlns="${NS}spreadsheetml/2006/main"><dimension ref="A1:${end}"/><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${cols.map(([, w], i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData><row r="1" ht="22" customHeight="1">${cols.map(([n, , s], i) => cell(n, i, 1, s ? S.middle : S.head)).join('')}</row>${rows.map((l, y) => `<row r="${y + 2}">${l.map((v, i) => cell(v, i, y + 2, cols[i][2] ?? 0)).join('')}</row>`).join('')}</sheetData><autoFilter ref="A1:${end}"/></worksheet>`; });
  const n = sheets.length, xf = num => `<xf numFmtId="${num}" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="center"/></xf>`, head = place => `<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="${place}" vertical="center"/></xf>`;
  return zip([
    ['[Content_Types].xml', `${XML}<Types xmlns="${NS}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/>${pages.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`],
    ['_rels/.rels', `${XML}<Relationships xmlns="${NS}package/2006/relationships"><Relationship Id="rId1" Type="${NS}officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `${XML}<workbook xmlns="${NS}spreadsheetml/2006/main" xmlns:r="${NS}officeDocument/2006/relationships"><bookViews><workbookView activeTab="0"/></bookViews><sheets>${sheets.map((s, i) => `<sheet name="${esc(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets><definedNames>${sheets.map((s, i) => `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">'${esc(s.name)}'!$A$1:$${col(s.cols.length - 1)}$${s.rows.length + 1}</definedName>`).join('')}</definedNames></workbook>`],
    ['xl/_rels/workbook.xml.rels', `${XML}<Relationships xmlns="${NS}package/2006/relationships">${pages.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${NS}officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${n + 1}" Type="${NS}officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rId${n + 2}" Type="${NS}officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/></Relationships>`],
    ['xl/styles.xml', `${XML}<styleSheet xmlns="${NS}spreadsheetml/2006/main"><numFmts count="4"><numFmt numFmtId="164" formatCode="yyyy\\-mm\\-dd"/><numFmt numFmtId="165" formatCode="hh:mm"/><numFmt numFmtId="166" formatCode="+#,##0;\\-#,##0;0"/><numFmt numFmtId="167" formatCode="0.0"/></numFmts><fonts count="2"><font><sz val="12"/><name val="${font}"/></font><font><b/><sz val="12"/><color rgb="FFFFFFFF"/><name val="${font}"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF0B4A37"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="9"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>${head('left')}${xf(164)}${xf(165)}${xf(166)}${xf(9)}${xf(167)}${xf(3)}${head('center')}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`],
    ['xl/sharedStrings.xml', `${XML}<sst xmlns="${NS}spreadsheetml/2006/main" count="${used}" uniqueCount="${words.size}">${[...words.keys()].map(w => `<si><t xml:space="preserve">${esc(w)}</t></si>`).join('')}</sst>`],
    ...pages.map((x, i) => [`xl/worksheets/sheet${i + 1}.xml`, x])]);
}
const TABLE = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ n >>> 1 : n >>> 1; return n >>> 0; }), crc = b => { let c = ~0; for (const x of b) c = TABLE[(c ^ x) & 255] ^ c >>> 8; return ~c >>> 0; };
// A zip file, packed where the browser can do that. Older ones get it unpacked, which every program reads as well.
async function zip(files) {
  const le = (...l) => l.flatMap(([v, n]) => Array.from({ length: n }, (_, i) => v >>> 8 * i & 255)), out = [], list = []; let at = 0;
  for (const [name, text] of files) {
    const id = new TextEncoder().encode(name), raw = new TextEncoder().encode(text); let data = raw, how = 0; try { const small = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer()); if (small.length < raw.length) { data = small; how = 8; } } catch {}
    const facts = [[20, 2], [0x0800, 2], [how, 2], [0, 2], [0x21, 2], [crc(raw), 4], [data.length, 4], [raw.length, 4], [id.length, 2], [0, 2]], head = le([0x04034b50, 4], ...facts);
    out.push(Uint8Array.from(head), id, data); list.push(Uint8Array.from(le([0x02014b50, 4], [20, 2], ...facts, [0, 2], [0, 2], [0, 2], [0, 4], [at, 4])), id); at += head.length + id.length + data.length;
  }
  const size = list.reduce((n, x) => n + x.length, 0); return new Blob([...out, ...list, Uint8Array.from(le([0x06054b50, 4], [0, 2], [0, 2], [files.length, 2], [files.length, 2], [size, 4], [at, 4], [0, 2]))], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
// Everything from the server, a month at a time. api(path) answers with what is there.
export async function collect(api) { const [board, { people }, { spans }] = [await api('board'), await api('people'), await api('sheet')], matches = []; for (const k of spans) matches.push(...(await api('sheet/' + k)).matches); return { board, people, matches }; }
