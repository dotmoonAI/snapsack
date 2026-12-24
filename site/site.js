// The whole page is one sack. You scroll, and it opens, closes, and changes its color. What jumps out of it is real: it is found by the same code as in the app.
import { CARDS, COLORS, MARK, Sack, name } from './app/sack.js';
import { Body, clamp, mix, still } from './app/spring.js';
import { rank } from './app/seek.js';
import PICS from './pics.js';

const PT = { 'Describe a screenshot. Snapsack finds it.': 'Descreva um print. O Snapsack acha.', 'Free on Windows and Android': 'Grátis no Windows e no Android', 'Go on, ask for another one.': 'Vai, pede outro.', 'Describe a screenshot': 'Descreva um print', 'It looks once, and remembers.': 'Ele olha uma vez, e lembra.', 'It’s your sack.': 'É só seu.', 'Your screenshots stay on your device. Each one is read once, and DotMoon keeps no copy.': 'Seus prints ficam no seu aparelho. Cada um é lido uma vez, e a DotMoon não guarda cópia.', 'Your AI can reach in too.': 'Sua IA também acha.', 'Works with any app that speaks MCP.': 'Funciona com qualquer app que fala MCP.', 'Press play.': 'Aperte o play.', 'Music and sound created in collaboration with ElevenLabs': 'Música e sons criados em colaboração com a ElevenLabs', 'Film': 'Filme', 'Play the film': 'Ver o filme', 'What did you lose?': 'O que você perdeu?', 'Privacy': 'Privacidade', 'Not in here.': 'Esse não está aqui.', 'Snapsack. Describe a screenshot, and it finds it.': 'Snapsack. Descreva um print, e ele acha.' };
const pt = /^pt/i.test(navigator.language), t = s => pt ? PT[s] ?? s : s, $ = s => document.querySelector(s), all = s => [...document.querySelectorAll(s)], html = document.documentElement, calm = still.matches;
if (pt) { html.lang = 'pt-BR'; document.title = t('Snapsack. Describe a screenshot, and it finds it.'); } for (const e of all('[data-t]')) e.textContent = t(e.dataset.t); for (const e of all('[data-l]')) e.ariaLabel = t(e.dataset.l);
const LINES = pt ? ['a senha do wifi', 'meu voo', 'o bolo de limão', 'aquela música', 'as flores da vovó'] : ['the wifi password', 'my flight', 'that lemon cake', 'the song i liked', 'grandma’s flowers'];

/* ---- the screens: where the rim is, and which of the app's six colors the sack has */
const phone = () => W < 700, sections = all('section:not([hidden])'), film = !$('#film').hidden;
const LOOKS = [{ key: 'hero', color: 'peach', top: () => H * (phone() ? .37 : .38) }, { key: 'find', color: 'peach', top: () => H * (phone() ? .66 : .67) }, { key: 'in', color: 'sky', top: () => -(R() - Math.sqrt(R() ** 2 - (W / 2) ** 2)) - 170 }, { key: 'own', color: 'mint', top: () => H * (phone() ? .56 : .6) }, { key: 'ai', color: 'lilac', top: () => H * (phone() ? .5 : .44) }, ...film ? [{ key: 'film', color: 'night', top: () => H * (phone() ? .56 : .76) }] : [], { key: 'end', color: 'butter', top: () => H * (phone() ? .4 : .37) }];
const canvas = $('#sack'), g = canvas.getContext('2d'), sack = new Sack(), at = key => LOOKS.findIndex(l => l.key === key), R = () => sack.R; let W = 0, H = 0, room = 1;
const hex = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)), KEYS = ['sky', 'sack', 'fold', 'string', 'ink'], RGB = Object.fromEntries(Object.entries(COLORS).map(([k, c]) => [k, Object.fromEntries(KEYS.map(n => [n, hex(c[n])]))])), blend = (a, b, k) => `rgb(${a.map((v, i) => Math.round(mix(v, b[i], k)))})`, soft = k => { k = clamp(k); return k * k * (3 - 2 * k); }, glide = k => { k = clamp(k); return k < .5 ? 4 * k ** 3 : 1 - (2 - 2 * k) ** 3 / 2; };
const pics = PICS.map(p => { const img = new Image(); img.decoding = 'async'; img.src = `/snapsack/pics/${p.id}.webp`; return { ...p, img }; });

function measure() {
  const w = innerWidth, h = Math.max(innerHeight, canvas.offsetHeight); if (w === W && h === H) return; W = w; H = h; const d = Math.min(devicePixelRatio || 1, 2); canvas.width = Math.round(W * d); canvas.height = Math.round(H * d); g.setTransform(d, 0, 0, d, 0, 0); sack.size(W, H); room = sections[0].offsetHeight; if (phone()) sack.R = Math.max(sack.R, H * .7);
  const wide = Math.min(W * (phone() ? .9 : .62), H * .62 * 16 / 9); html.style.setProperty('--fw', wide + 'px'); html.style.setProperty('--fy', Math.max(74, H * (phone() ? .56 : .76) * .5 - wide * 9 / 32 + 18) + 'px'); html.style.setProperty('--ay', H * (phone() ? .17 : .19) + 'px'); html.style.setProperty('--sy', H * (phone() ? .2 : .22) + 'px'); write();
}

/* ---- it finds things */
const field = $('#ask input'), typed = $('#typed'), about = $('#about'), pen = document.createElement('canvas').getContext('2d'); let auto = true, line = 0, shown = '', found = [], wait = 1.2, phase = 'type', asked = '';
function write() { typed.textContent = shown; pen.font = '680 100px Hanken'; const wide = pen.measureText(shown || LINES[line]).width * .955; html.style.setProperty('--big', Math.min(H * (W < 700 ? .1 : .17), W * .86 / wide * 100, W < 700 ? 74 : 150) + 'px'); }
/** The ones it found stand in the sack, the best one in front. The others go back in. */
function look(text) {
  asked = text; const list = text.trim() ? rank(pics, text.replace(/[’']s\b/g, '')).slice(0, W < 700 ? 1 : 3).filter((r, i, list) => r.score > list[0].score * .4).map(r => r.shot) : [], gone = found.filter(p => !list.includes(p)); for (const p of gone) p.body?.go({ up: -.25 }, { stiff: 170, loose: 1 });
  list.forEach((p, i) => { const side = i ? (i % 2 ? 1 : -1) : 0, to = { x: side * (W < 700 ? .3 : .27), up: i ? .52 : 1, r: side * 9 + (i ? 0 : -1.5) }; if (!p.body || p.body.at.up < -.1) { p.body ??= new Body({ x: 0, up: -.25, r: 0 }, () => {}); p.body.put({ x: to.x * .6, up: -.25, r: side * -20 }); setTimeout(() => sack.push(W / 2 + to.x * W, -330, W * .09), i * 90); } p.body.go(to, { wait: i * 90, stiff: 120, loose: .56 }); });
  found = [...gone, ...list.toReversed()]; const best = list[0]; about.textContent = best ? best.about[pt ? 'pt' : 'en'] : text.trim() ? t('Not in here.') : ''; if (!best && text.trim()) { sack.push(W * .4, 260, W * .1); sack.push(W * .6, 260, W * .1); }
}
let later = 0; field.addEventListener('focus', () => { if (!auto) return; auto = false; shown = field.value = ''; write(); }); field.addEventListener('input', () => { auto = false; shown = field.value; write(); clearTimeout(later); later = setTimeout(() => look(shown), 260); });
field.addEventListener('keydown', e => { if (e.key === 'Enter') { clearTimeout(later); look(shown); } }); field.addEventListener('blur', () => { if (!field.value.trim()) { auto = true; phase = 'type'; wait = .5; line = (line + 1) % LINES.length; } });
/** As long as nobody types, it asks for something itself. */
function ask(dt, on) {
  if (!auto) return; if (!on) { if (shown && !calm) { wait = .25; phase = 'type'; } return; } if (calm) { if (!shown) { shown = LINES[0]; write(); look(shown); } return; } wait -= dt; if (wait > 0) return; const text = LINES[line];
  if (phase === 'type') { if (shown === text) { look(text); phase = 'stay'; wait = 3.8; return; } if (!text.startsWith(shown)) shown = ''; shown = text.slice(0, shown.length + 1); wait = .035 + Math.random() * .05; write(); }
  else if (phase === 'stay') { phase = 'clear'; look(''); wait = .35; } else { shown = shown.slice(0, -2); wait = .02; if (!shown) { line = (line + 1) % LINES.length; phase = 'type'; wait = .35; } write(); }
}
function picture(p, x, y, w, turn, edge, glow = 0) { const h = w * p.high / p.wide; g.save(); g.translate(x, y); g.rotate(turn); if (edge) { g.save(); g.shadowColor = '#00000038'; g.shadowBlur = 34; g.shadowOffsetY = 16; g.fillStyle = '#fff'; g.beginPath(); g.roundRect(-w / 2 - edge, -edge, w + 2 * edge, h + 2 * edge, Math.min(30, w * .08) + edge); g.fill(); g.restore(); } g.beginPath(); g.roundRect(-w / 2, 0, w, h, Math.min(30, w * .08)); g.clip(); g.fillStyle = '#ffffff14'; g.fill(); if (p.img.complete && p.img.naturalWidth) g.drawImage(p.img, -w / 2, 0, w, h); g.restore(); return h; }

/* ---- plain cards that jump, like in the logo of the world */
let cards = [], soon = .5, side = .3, count = 0;
function toss(up) { side = (side + .382 + Math.random() * .1) % 1; const x = mix(.1, .9, side), way = x > .5 ? -1 : 1; cards.push({ x, to: up ? way * .1 : way * mix(.05, .2, Math.random()), t: 0, long: up ? 1.5 : mix(1.45, 1.95, Math.random()), high: up ? 0 : mix(.5, 1, Math.random()), up, spin: way * mix(2.4, 5.4, Math.random()), from: Math.random() - .5, ink: CARDS[count++ % 5] }); sack.push(x * W, -150, 90); }
function flying(dt) {
  const k = sack.k, w = 92 * k * (W < 700 ? 1.1 : 1), h = 60 * k * (W < 700 ? 1.1 : 1), b = 5 * k; cards = cards.filter(c => { const was = c.t; c.t += dt / c.long; if (!c.up && c.t >= .97 && was < .97) sack.push((c.x + c.to) * W, 190, 90); return c.t < 1; });
  for (const c of cards) { const p = c.t, x = (c.x + c.to * p) * W, y = sack.still(x) + 60 * k - (c.up ? p ** 1.6 * (sack.still(x) + 200) : 4 * p * (1 - p) * (60 * k + H * .3 * c.high)); g.save(); g.translate(x, y); g.rotate(c.from + c.spin * p); g.fillStyle = '#fff'; g.beginPath(); g.roundRect(-w / 2 - b, -h / 2 - b, w + 2 * b, h + 2 * b, 17 * k); g.fill(); g.fillStyle = c.ink; g.beginPath(); g.roundRect(-w / 2, -h / 2, w, h, 12 * k); g.fill(); g.fillStyle = '#ffffffb0'; g.beginPath(); g.roundRect(-w / 2 + 11 * k, -h / 2 + 11 * k, 21 * k, 8 * k, 4 * k); g.fill(); g.restore(); }
}

/* ---- inside: it looks at one after another */
let lit = 0, turn = 0; const seen = $('#seen'), order = [6, 3, 8, 5, 0, 12, 13, 2, 9, 11, 4, 1, 10, 7], glow = pics.map(() => 0);
function inside(dt, drop) {
  const n = W < 700 ? 3 : 6, gap = W < 700 ? 12 : 22, wide = (W - gap * (n + 1)) / n, tall = H * (W < 700 ? .72 : .78); turn += dt; if (turn > 1.5 || !seen.textContent) { turn = 0; lit = (lit + 1) % order.length; seen.textContent = pics[order[lit]].about[pt ? 'pt' : 'en']; }
  const cols = Array.from({ length: n }, () => []); order.forEach((i, j) => cols[j % n].push(i)); g.save(); g.beginPath(); g.rect(0, 0, W, H); g.clip();
  cols.forEach((list, c) => { const size = i => wide * pics[i].high / pics[i].wide + gap, loop = list.reduce((s, i) => s + size(i), 0), times = Math.ceil((tall + loop) / loop) + 1; let y = -((sack.t * (c % 2 ? 9 : 14) + c * 170) % loop) + drop; for (let r = 0; r < times; r++) for (const i of list) { const h = size(i); if (y < H && y + h > 0) { g.globalAlpha = mix(.2, 1, glow[i]) * clamp((tall + 120 - y) / 190); const w = wide * mix(1, 1.05, glow[i]); picture(pics[i], gap + c * (wide + gap) + wide / 2, y - h * .025 * glow[i], w, 0, 0); } y += h; } });
  const ends = g.createLinearGradient(0, 0, 0, H), dark = sack.color.sack, none = dark.replace('rgb', 'rgba').replace(')', ',0)'); [[0, .8], [.13, 0], [.42, 0], [W < 700 ? .72 : .74, 1], [1, 1]].forEach(([at, o]) => ends.addColorStop(at, o === 1 ? dark : o ? dark.replace('rgb', 'rgba').replace(')', `,${o})`) : none)); g.globalAlpha = 1; g.fillStyle = ends; g.fillRect(0, 0, W, H); g.restore(); glow.forEach((v, i) => { glow[i] = v + ((order[lit] === i ? 1 : 0) - v) * (1 - Math.exp(-dt * (order[lit] === i ? 9 : 4))); });
}


/* ---- hands */
const downs = all('.get'); let step = .016;
canvas.addEventListener('pointerdown', e => { if (e.button) return; const now = LOOKS[here].key; if (now === 'find' && e.clientY < sack.top) { field.focus({ preventScroll: true }); return; } if (now === 'in') { turn = 9; return; } sack.push(e.clientX, 420, 100); if (now === 'hero' || now === 'end') for (let i = 0; i < 7; i++) setTimeout(() => toss(), i * 70); if (now === 'ai') for (let i = 0; i < 4; i++) setTimeout(() => toss(true), i * 110); if (now === 'own') sack.bow.v += 7; });
let mouse = 0; addEventListener('pointermove', e => { if (e.pointerType !== 'mouse' || calm) return; const rim = sack.rim(e.clientX), was = mouse; mouse = e.clientY; if (Math.abs(e.clientY - rim) < 30 && was) sack.push(e.clientX, clamp((e.clientY - was) * 5, -130, 130), 70); }, { passive: true });
addEventListener('keydown', e => { if (e.ctrlKey || e.metaKey || e.altKey || LOOKS[here].key !== 'find' || document.activeElement !== document.body || e.key.length !== 1 || e.key === ' ') return; field.focus({ preventScroll: true }); });

/* ---- the film, and the downloads: they show up on their own once there is something to download */
const video = $('#video'), box = $('#show'); if (film) { $('#to').hidden = false; if (pt) { video.src = '/snapsack/filme.mp4'; video.poster = '/snapsack/poster-pt.webp'; } const watch = () => { if (video.paused) video.play().catch(() => {}); else video.pause(); }; box.addEventListener('click', watch); video.addEventListener('playing', () => box.classList.add('on')); video.addEventListener('pause', () => box.classList.remove('on')); video.addEventListener('ended', () => { box.classList.remove('on'); video.load(); }); $('#to').addEventListener('click', e => { e.preventDefault(); scrollTo({ top: at('film') * room, behavior: calm ? 'instant' : 'smooth' }); }); }
const OUT = 'https://github.com/dotmoonAI/snapsack/releases/latest/download/'; fetch('https://api.github.com/repos/dotmoonAI/snapsack/releases/latest').then(r => r.ok ? r.json() : null).then(out => { const there = new Set(out?.assets?.map(a => a.name)), ways = [['Windows', 'Snapsack.exe'], ['Android', 'Snapsack.apk']].filter(w => there.has(w[1])); if (/Android/.test(navigator.userAgent)) ways.reverse(); for (const get of downs) get.append(...ways.map(([on, file], i) => { const a = document.createElement('a'); a.href = OUT + file; a.translate = false; a.innerHTML = i ? '' : `<svg viewBox="22 14 210 220" aria-hidden="true"><path fill-rule="evenodd" d="${MARK}"/></svg>`; a.append(on); return a; })); }).catch(() => {});

/* ---- and everything moves */
let before = 0, born = calm ? 1 : 0, here = 0, theme = '', was = null; const last = LOOKS.length - 1;
const show = (e, o, y) => { const on = o > .004; e.style.visibility = on ? 'visible' : 'hidden'; if (on) { e.style.opacity = o; e.style.transform = `translateY(${y.toFixed(1)}px)`; } };
function frame(ms) {
  requestAnimationFrame(frame); if (document.hidden) return; measure(); const dt = step = Math.min(.034, (ms - before) / 1000 || .016); before = ms; born = Math.min(1, born + dt / 1.5);
  const p = clamp(scrollY / room, 0, last), i = Math.min(last - 1, Math.floor(p)), raw = clamp((p - i - .26) / .6), k = glide(raw), a = LOOKS[i], b = LOOKS[i + 1], now = raw < .5 ? i : i + 1; here = now; const how = key => a.key === key ? 1 - k : b.key === key ? k : 0, fade = key => { const j = at(key); return j === i ? 1 - soft(raw / .34) : j === i + 1 ? soft((raw - .62) / .38) : 0; };
  // Between two colors, the sack is inside out for a moment: it only changes while it moves.
  const A = RGB[a.color], B = RGB[b.color], c = Object.fromEntries(KEYS.map(n => [n, blend(A[n], B[n], soft((raw - .2) / .6))])); sack.color = c; const come = 1 - (1 - clamp(born / .8)) ** 4; sack.top = mix(mix(H * 1.05, a.top(), come), b.top(), k); if (was !== null && Math.abs(sack.top - was) > .5) sack.push(W / 2, clamp((was - sack.top) * -2.2, -60, 60), W * .3); was = sack.top; sack.bow.pull = how('own') * .8; if (!calm) sack.step(dt); else sack.t = 1;
  g.fillStyle = c.sky; g.fillRect(0, 0, W, H); const busy = Math.max(how('hero'), how('end'));
  if (!calm) { soon -= dt; if (soon < 0 && born === 1) { if (busy > .8) { toss(); soon = mix(.35, .75, Math.random()); } else if (how('ai') > .8) { toss(true); soon = mix(.4, .7, Math.random()); } } } flying(dt);
  // What was found stands behind the rim.
  const f = how('find'); ask(dt, f > .9); if (f > .01) for (const q of found) { if (!q.body || q.body.at.up <= -.24) continue; const { x, up, r } = q.body.at, tall = q.high > q.wide, w = tall ? Math.min(W * .46, H * .27) : Math.min(W * .74, H * .56), X = W / 2 + x * W, rim = sack.still(X), reach = Math.min(H * (tall ? (phone() ? .39 : .345) : .36), w * q.high / q.wide * .84) * up * f - (1 - f) * 60; picture(q, X, rim - reach, w, r * Math.PI / 180, Math.max(5, W * .0045)); }
  // The name walks over the rim.
  const big = Math.min(W * (phone() ? .207 : .19), sack.R * .26, H * .34), out = how('hero'); if (out > .02) { g.save(); g.globalAlpha = clamp(out * 2.2 - 1); name(g, sack, 'Snapsack', { size: big, color: c.ink, weight: 700, born: calm ? 1 : clamp((born - .35) / .6) }); g.restore(); }
  sack.draw(g); const n = how('in'); if (n > .02) { g.save(); g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W + 24; x += 24) g.lineTo(x, sack.rim(x)); g.lineTo(W, H); g.clip(); inside(dt, Math.max(0, sack.top + 200) + (1 - n) * 120); g.restore(); if (n < .99) sack.string(g); }
  // The words.
  sections.forEach((s, j) => { const key = LOOKS[j].key, o = fade(key) * (j ? 1 : clamp((born - .6) / .4)), y = (1 - o) * (j === i ? -24 : 30); for (const e of s.children) if (!e.classList.contains('only')) { show(e, o, y); if (e.classList.contains('low')) e.style.setProperty('--y', LOOKS[j].top() + H * (phone() ? .13 : key === 'ai' ? .24 : key === 'end' ? .2 : key === 'find' ? .16 : key === 'film' ? .1 : .125) + 'px'); } s.inert = o < .5; }); if (film && fade('film') < .5 && !video.paused) video.pause();
  html.style.setProperty('--ink', c.ink); html.style.setProperty('--string', c.string); html.style.setProperty('--head', sack.top < 30 ? '#fff' : c.ink); const bar = sack.top < 30 ? c.sack : c.sky; if (theme !== bar) { document.querySelector('meta[name=theme-color]').content = html.style.background = theme = bar; }
}
document.fonts.load('680 90px Hanken').finally(() => { measure(); requestAnimationFrame(frame); });
