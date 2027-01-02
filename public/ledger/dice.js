// Three dice in a bowl. They come down on top of whatever page is open and change nothing in the ledger.
// Every throw is made here on the device, from the browser's own source of chance, so it works without internet too.
export const SIDES = 6, DICE = 3;
// One die. Numbers that would make some sides a little more likely than others are thrown away.
export function one(bytes = n => crypto.getRandomValues(new Uint8Array(n))) { for (;;) for (const b of bytes(8)) if (b < 252) return b % SIDES + 1; }
export const roll = bytes => Array.from({ length: DICE }, () => one(bytes));

// Which spots a side has, on a grid of nine; and how the cube has to turn to show that side from above.
const SPOTS = { 1: [5], 2: [3, 7], 3: [3, 5, 7], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] }, TURN = { 1: [0, 0], 2: [90, 0], 3: [0, -90], 4: [0, 90], 5: [-90, 0], 6: [0, 180] };
const side = n => `<div class="side s${n}">${SPOTS[n].map(p => `<i style="grid-area:${Math.ceil(p / 3)}/${(p - 1) % 3 + 1}"></i>`).join('')}</div>`;
const CUBE = [1, 2, 3, 4, 5, 6].map(side).join(''), PLACES = [[-27, -17], [25, -23], [-1, 25]];
export function bowl(words, close) {
  const el = document.createElement('div'); el.id = 'dice'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', words.dice);
  el.innerHTML = `<button class="back" data-d="close">${words.back}</button><button class="bowl" data-d="roll" aria-label="${words.again}"><svg viewBox="0 0 400 400" aria-hidden="true"><circle cx="200" cy="206" r="192" fill="#0c1b31" opacity=".45"/><circle cx="200" cy="200" r="192" fill="#fff"/><circle cx="200" cy="200" r="181" fill="none" stroke="#22406b" stroke-width="7"/><circle cx="200" cy="200" r="168" fill="none" stroke="#22406b" stroke-width="2"/><circle cx="200" cy="200" r="149" fill="#e6ecf0"/><circle cx="200" cy="204" r="141" fill="#f5f8f8"/><g fill="none" stroke="#22406b" stroke-width="2.5">${Array.from({ length: 24 }, (_, i) => `<path transform="rotate(${i * 15} 200 200)" d="M191 43c0-6 4-9 9-9s9 3 9 9M196 43c0-3 2-4 4-4s4 1 4 4"/>`).join('')}</g></svg>${PLACES.map((_, i) => `<span class="die" data-i="${i}"><span class="cube">${CUBE}</span></span>`).join('')}</button><p class="sum" aria-live="polite"></p><button class="main" data-d="roll">${words.again}</button>`;
  document.body.append(el); const turns = PLACES.map(() => [0, 0]), calm = matchMedia('(prefers-reduced-motion: reduce)').matches, sum = el.querySelector('.sum'); let timer = 0;
  const any = (a, b) => a + Math.random() * (b - a); // only for where they lie, not for what they show
  function go() {
    const l = roll(), swing = any(0, 360); clearTimeout(timer); sum.textContent = ''; el.classList.add('going'); el.dataset.roll = l.join('');
    l.forEach((n, i) => {
      const d = el.querySelector(`[data-i="${i}"]`), t = turns[i], a = Math.hypot(...PLACES[i]) + any(-3, 3), w = Math.atan2(PLACES[i][1], PLACES[i][0]) + (swing + any(-9, 9)) * Math.PI / 180;
      for (const k of [0, 1]) t[k] = Math.ceil(t[k] / 360 + (calm ? 0 : 1.2 + Math.random() * 2)) * 360 + TURN[n][k]; // on from where it is, at least once around
      d.style.setProperty('--px', Math.cos(w) * a * .62); d.style.setProperty('--py', Math.sin(w) * a * .62); d.style.setProperty('--z', `${any(-40, 40)}deg`); d.style.setProperty('--t', `${.9 + i * .14}s`); d.querySelector('.cube').style.transform = `rotateX(${t[0]}deg) rotateY(${t[1]}deg)`;
    });
    timer = setTimeout(() => { el.classList.remove('going'); sum.innerHTML = `${words.total3}<strong>${l.reduce((a, b) => a + b)}</strong><span class="each3">${l.join(' + ')}</span>`; }, calm ? 30 : 1230);
  }
  el.addEventListener('click', e => { const d = e.target.closest('[data-d]')?.dataset.d; if (d === 'close') close(); else if (d === 'roll' && !el.classList.contains('going')) go(); });
  el.addEventListener('keydown', e => { if (e.key !== 'Tab') return; const l = [...el.querySelectorAll('button')], at = l.indexOf(document.activeElement); e.preventDefault(); l[(at + (e.shiftKey ? -1 : 1) + l.length) % l.length].focus(); });
  requestAnimationFrame(() => requestAnimationFrame(go)); el.querySelector('.main').focus({ preventScroll: true }); return () => { clearTimeout(timer); el.remove(); };
}
