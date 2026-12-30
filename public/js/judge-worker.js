// Judges a match away from the page, so that the game stays smooth. In: {m, n}. Out: {done, of} now and then, and {review} or {bad} at the end.
import { review } from './judge.js';
onmessage = ({ data: { m, n } }) => { try { const it = review(m, n); let r, at = 0; while (!(r = it.next()).done) if (performance.now() - at > 150) { at = performance.now(); postMessage(r.value); } postMessage({ review: r.value }); } catch (e) { postMessage({ bad: String(e?.message || e) }); } };
