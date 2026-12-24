// Our own tile faces, drawn in code on a 60 x 80 face. put(document) adds them once; tile(kind) then points at them.
import { G } from './glyphs.js';
const INK = '#1d2f6f', RED = '#c3262b', GRN = '#127a4b', BLU = '#1f4fa3';
const ch = (c, x, y, size, fill) => { const [w, h, d] = G[c], s = size / 100; return `<path transform="translate(${(x - w * s / 2).toFixed(1)} ${(y - h * s / 2).toFixed(1)}) scale(${s.toFixed(3)})" d="${d}" fill="${fill}" stroke="${fill}" stroke-width="2.6"/>`; };
const mark = (t, fill, x = 7.5) => `<text x="${x}" y="13.5" font-size="12" font-weight="700" text-anchor="middle" fill="${fill}" font-family="system-ui,sans-serif">${t}</text>`;

// dots: a coin with a pierced middle
const coin = (x, y, r, c) => `<g transform="translate(${x} ${y})"><circle r="${r}" fill="${c}"/><circle r="${(r * .7).toFixed(1)}" fill="none" stroke="#fffdf4" stroke-width="${(r * .16).toFixed(2)}"/>${[0, 45, 90, 135].map(a => `<ellipse rx="${(r * .13).toFixed(2)}" ry="${(r * .5).toFixed(2)}" fill="#fffdf4" transform="rotate(${a})"/>`).join('')}<circle r="${(r * .2).toFixed(2)}" fill="${c}"/></g>`;
const D = {
  1: null, 2: [[30, 21, GRN], [30, 59, BLU]], 3: [[14, 17, BLU], [30, 40, RED], [46, 63, GRN]], 4: [[17, 21, BLU], [43, 21, GRN], [17, 59, GRN], [43, 59, BLU]],
  5: [[15, 17, BLU], [45, 17, GRN], [30, 40, RED], [15, 63, GRN], [45, 63, BLU]], 6: [[18, 15, GRN], [42, 15, GRN], [18, 42, RED], [42, 42, RED], [18, 65, RED], [42, 65, RED]],
  7: [[13, 12, GRN], [30, 20, GRN], [47, 28, GRN], [18, 48, RED], [42, 48, RED], [18, 68, RED], [42, 68, RED]], 8: [0, 1, 2, 3].flatMap(r => [[18, 11.5 + r * 19, BLU], [42, 11.5 + r * 19, BLU]]),
  9: [0, 1, 2].flatMap(r => [12, 30, 48].map(x => [x, 14 + r * 26, [GRN, RED, BLU][r]])),
};
const R = { 2: 15, 3: 12.5, 4: 12.5, 5: 11.5, 6: 10.8, 7: 9, 8: 9, 9: 8.6 };
const big = `<g transform="translate(30 40)"><circle r="25" fill="${GRN}"/><circle r="21" fill="#fffdf4"/>${Array.from({ length: 12 }, (_, i) => `<ellipse cy="-15.5" rx="3" ry="4.6" fill="${i % 2 ? BLU : GRN}" transform="rotate(${i * 30})"/>`).join('')}<circle r="10" fill="${RED}"/><circle r="6.2" fill="none" stroke="#fffdf4" stroke-width="1.6"/><circle r="2.4" fill="#fffdf4"/></g>`;

// bamboo: a jointed stick
const stick = (x, y, h, c, a = 0) => `<g transform="translate(${x} ${y})${a ? ` rotate(${a})` : ''}"><rect x="-3.3" y="${-h / 2}" width="6.6" height="${h}" rx="2.6" fill="${c}"/><rect x="-4.4" y="${-h / 2}" width="8.8" height="3.4" rx="1.7" fill="${c}"/><rect x="-4.4" y="-1.8" width="8.8" height="3.6" rx="1.8" fill="${c}"/><rect x="-4.4" y="${h / 2 - 3.4}" width="8.8" height="3.4" rx="1.7" fill="${c}"/><path d="M-.6 ${-h / 2 + 5}V-3.4M-.6 3.4V${h / 2 - 5}" stroke="#fffdf4" stroke-width="1.1" opacity=".75"/></g>`;
const S = {
  2: [[30, 21, 31, GRN], [30, 59, 31, BLU]], 3: [[30, 21, 31, BLU], [17, 59, 31, GRN], [43, 59, 31, GRN]], 4: [[17, 21, 31, BLU], [43, 21, 31, GRN], [17, 59, 31, GRN], [43, 59, 31, BLU]],
  5: [[13, 21, 31, GRN], [47, 21, 31, BLU], [30, 40, 31, RED], [13, 59, 31, BLU], [47, 59, 31, GRN]], 6: [13, 30, 47].flatMap(x => [[x, 21, 31, GRN], [x, 59, 31, BLU]]),
  7: [[30, 14, 20, RED], ...[13, 30, 47].flatMap(x => [[x, 40, 21, x === 30 ? BLU : GRN], [x, 65, 21, x === 30 ? BLU : GRN]])],
  8: [[10, 22, 28, GRN], [23.5, 22, 27, GRN, 32], [36.5, 22, 27, GRN, -32], [50, 22, 28, GRN], [10, 58, 28, BLU], [23.5, 58, 27, BLU, -32], [36.5, 58, 27, BLU, 32], [50, 58, 28, BLU]],
  9: [0, 1, 2].flatMap(r => [13, 30, 47].map((x, i) => [x, 14.5 + r * 25.5, 22, [GRN, RED, BLU][i]])),
};
// one bamboo is a sparrow, since the game is named after one
const sparrow = `<g><path d="M42 70L31 50 39 47 50 66Z" fill="${BLU}"/><path d="M36 71L28 52 35 50 44 69Z" fill="${GRN}"/><path d="M12 33C12 21 21 13 30 14c10 1 15 9 14 18 4 12-2 24-13 25C19 58 12 47 14 38Z" fill="${GRN}"/><path d="M13 39c3 9 9 14 17 14-3 4-7 4-10 3-7-3-9-10-7-17Z" fill="#fffdf4" opacity=".85"/><path d="M27 31c10-2 17 6 17 18-3 5-7 7-11 7-7-5-10-14-6-25Z" fill="${RED}"/><path d="M31 36c5 1 9 6 9 14M30 42c4 1 6 5 6 10" stroke="#fffdf4" stroke-width="1.6" fill="none" stroke-linecap="round"/><path d="M14 23L4 28l10 4Z" fill="${RED}"/><circle cx="21" cy="24" r="4" fill="#fffdf4"/><circle cx="20.3" cy="24" r="2" fill="${INK}"/><path d="M20 14c-1-5 2-8 5-9 0 3 1 5 3 6 1-3 4-4 6-4-1 4-3 7-6 8Z" fill="${BLU}"/><path d="M23 57l-2 14m0 0l-6 2m6-2l5 3M29 57l0 14m0 0l-5 3m5-3l5 2" stroke="${RED}" stroke-width="2" fill="none" stroke-linecap="round"/></g>`;

// flowers and seasons: one small painting each
const petals = (x, y, r, n, c, mid) => `<g transform="translate(${x} ${y})">${Array.from({ length: n }, (_, i) => `<ellipse cy="${-r * .62}" rx="${r * (n > 6 ? .22 : .4)}" ry="${r * .52}" fill="${c}" transform="rotate(${i * 360 / n})"/>`).join('')}<circle r="${r * .26}" fill="${mid}"/></g>`;
const stem = d => `<path d="${d}" stroke="#5a4327" stroke-width="2.4" fill="none" stroke-linecap="round"/>`, blade = (d, c = GRN) => `<path d="${d}" stroke="${c}" stroke-width="2.6" fill="none" stroke-linecap="round"/>`;
const PIC = [
  stem('M14 74C24 62 24 50 42 40M27 57c-2-8-6-12-12-14') + petals(43, 39, 10, 5, '#d8456b', '#f3c14b') + petals(15, 43, 7.5, 5, '#d8456b', '#f3c14b') + petals(38, 60, 7, 5, '#e77f98', '#f3c14b'),
  blade('M30 74C28 58 18 48 8 46M30 74C31 58 42 50 53 51M30 74C27 62 14 60 7 63M30 74C36 62 48 62 54 66') + stem('M30 74C31 60 30 50 32 42') + petals(32, 40, 10, 5, '#8a5cc2', '#f3c14b'),
  stem('M31 75V52') + blade('M31 68c-8 0-12-3-14-8M31 66c8 0 11-4 13-8') + petals(31, 45, 14, 12, '#e39a1c', '#b3541e'),
  stick(20, 56, 38, GRN) + stick(33, 53, 44, '#2b9361') + blade('M36 42c6-2 10-1 15 3M36 46c6 2 9 6 11 11M17 47c-5-1-8 1-11 5'),
  stem('M8 72C22 66 32 56 50 50') + petals(24, 60, 8, 5, '#ef8fb0', '#c3262b') + petals(42, 49, 9, 5, '#ef8fb0', '#c3262b') + petals(43, 67, 6.5, 5, '#ef8fb0', '#c3262b'),
  `<path d="M6 68c8-5 16 3 24-1s16-2 24 1v6H6Z" fill="#4d9ad0"/>` + stem('M30 68V54') + petals(30, 50, 13, 7, '#e8628a', '#f3c14b') + `<ellipse cx="15" cy="66" rx="9" ry="3.4" fill="${GRN}"/>`,
  `<g fill="#d2622a"><path d="M31 74l-1-13-9 4 2-7-13-3 8-5-5-9 9 2 3-8 6 9 6-9 3 8 9-2-5 9 8 5-13 3 2 7-9-4Z"/></g>` + stem('M31 75V50'),
  `<path d="M4 74c10-6 20-6 28-3s16 2 24-1v5H4Z" fill="#a9c8de"/><path d="M30 38l13 16h-6l9 12H14l9-12h-6Z" fill="${GRN}"/><path d="M30 38l6 8-6 2-6-2ZM20 60l10 3 10-3 3 4H17Z" fill="#eaf4fa"/><rect x="27.500" y="66" width="5" height="7" fill="#5a4327"/>`,
];
const NAME = ['梅', '蘭', '菊', '竹', '春', '夏', '秋', '冬'], NUM = '一二三四伍六七八九';

export function face(k) {
  if (k < 9) return ch(NUM[k], 32, 23, k === 0 ? 27 : 29, INK) + ch('萬', 31, 57, 33, RED) + mark(k + 1, INK);
  if (k === 9) return big;
  if (k < 18) return D[k - 8].map(([x, y, c]) => coin(x, y, R[k - 8], c)).join('');
  if (k === 18) return sparrow;
  if (k < 27) return S[k - 17].map(a => stick(...a)).join('');
  if (k < 31) return ch('東南西北'[k - 27], 30.5, 43, 45, INK) + mark('ESWN'[k - 27], INK);
  if (k === 31) return ch('中', 30, 40, 54, RED);
  if (k === 32) return ch('發', 30, 40, 48, GRN);
  if (k === 33) return `<rect x="9" y="11" width="42" height="58" rx="5" fill="none" stroke="${BLU}" stroke-width="4"/><rect x="15" y="17" width="30" height="46" rx="3" fill="none" stroke="${BLU}" stroke-width="1.6"/>`;
  const i = k - 34, c = i < 4 ? RED : BLU; return PIC[i] + ch(NAME[i], 45, 15, 17, c) + `<text x="11" y="19" font-size="17" font-weight="800" text-anchor="middle" fill="${c}" font-family="system-ui,sans-serif">${i % 4 + 1}</text>`;
}
export function put(doc) {
  const svg = doc.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('width', 0); svg.setAttribute('height', 0); svg.style.position = 'absolute'; svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = Array.from({ length: 42 }, (_, k) => `<symbol id="k${k}" viewBox="0 0 60 80">${face(k)}</symbol>`).join(''); doc.body.prepend(svg);
}
