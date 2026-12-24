// Snapsack. You say what you remember, and the sack gives it back.
import { $, S, bag, bars, buzz, invoke, line, listen, make, phone, pic, pill, touch } from './base.js';
import { Sack, COLORS, CARDS, name } from './sack.js';
import { Body, clamp, each, mix, pause, still, tween } from './spring.js';
import { L, said, speak, tongue } from './say.js';
import { rank, taken, when, timed } from './seek.js';
import { after, ask, question } from './clear.js';
import { arrive, check, hang } from './fresh.js';
import { inside, wall } from './inside.js';
import { tags } from './tags.js';
import { view } from './view.js';

const root = document.documentElement, field = $('#ask textarea'), ghost = $('#ghost'), say = $('#say'), cloth = $('#cloth'), g = cloth.getContext('2d'), sack = new Sack();
let W = 0, H = 0, D = 1, born = 0, dirty = true, loud = null, swayed = 0;
const sky = $('#sky'), buzzed = () => { if (phone) for (const t of [0, 60, 130, 220, 330]) setTimeout(buzz, t); };
export { sack, sky, buzzed, live, place };
const seen = shot => !!shot.seen, waiting = () => S.shots.filter(s => !s.seen && !s.left);

// ---------- where everything is

export const top = new Body({ y: 2000 }, () => { sack.top = top.at.y; dirty = true; });
const HOME = { door: () => H * (W < 700 ? .45 : .43), may: () => H * (W < 700 ? .45 : .43), home: () => H * (S.shots.length ? .54 : .5), found: () => H * (W < 700 ? .655 : .67), inside: () => -(sack.still(0) - sack.top) - 230, fresh: () => HOME.inside(), clear: () => H * .54, tags: () => W < 700 ? H * .14 : Math.min(H * .2, 170) };
function measure() {
  // A window that is still hidden says it has no size at all.
  const w = Math.max(innerWidth, 300), h = Math.max(innerHeight, 300); if (W === w && H === h) return; W = w; H = h; D = Math.min(devicePixelRatio || 1, 2); cloth.width = Math.round(W * D); cloth.height = Math.round(H * D); g.setTransform(D, 0, 0, D, 0, 0); sack.size(W, H); root.style.setProperty('--edge', (W < 700 ? 5 : 6) + 'px');
  if (S.mode) { top.end(); top.put({ y: HOME[S.mode]() }); place(true); write(); floor(); if (S.mode === 'inside') wall(); if (S.mode === 'tags') tags(); }
}
/** Goes to another part of the app. Everything moves there from where it is. */
export function go(mode, { keep = false } = {}) {
  const was = S.mode; S.mode = mode; if (was) document.body.classList.remove(was); document.body.classList.add(mode); const dark = ['inside', 'fresh'].includes(mode); document.body.classList.toggle('dark', dark); bars(dark); if (mode !== 'home' && S.slow === 'sure') S.slow = '';
  $('#ask').classList.toggle('gone', !['home', 'found'].includes(mode)); field.disabled = !['home', 'found'].includes(mode); $('#back').hidden = !['found', 'inside', 'tags'].includes(mode); $('#bow').hidden = !['home', 'found'].includes(mode); if (mode !== 'found') { S.found = mode === 'inside' && keep ? S.found : []; S.cur = 0; }
  top.go({ y: HOME[mode]() }, was ? { stiff: 105, loose: .8 } : { stiff: 60, loose: .72 }); if (was) sack.push(W * .5, was === 'inside' || mode === 'found' ? -170 : 140, W * .4);
  if (mode === 'inside') inside(true); else if (was === 'inside') inside(false); if (mode === 'tags') tags(true); else if (was === 'tags') tags(false); if (mode === 'home' && !touch) setTimeout(() => field.focus({ preventScroll: true }), 30);
  place(); write(); tell();
}

// ---------- the frame

each((ms, dt) => {
  const moves = sack.step(Math.min(dt, .034)), sways = !still.matches && document.hasFocus() && S.mode !== 'inside'; swayed += dt; hang(dt); if (!moves && !dirty && !(sways && swayed > .032)) return; swayed = 0; dirty = false;
  g.clearRect(0, 0, W, H); if (['door', 'may'].includes(S.mode) || born > 0 && S.mode === 'home' && !S.met) { const size = Math.min(W * .81 / 4.62, H * .3); name(g, sack, 'Snapsack', { size, color: getComputedStyle(root).getPropertyValue('--ink').trim(), born }); }
  sack.draw(g); for (const c of cards.values()) c.draw(); const [x, y] = sack.knot(); $('#bow').style.transform = `translate(${x - (W < 700 ? 44 : 62)}px,${y - 26}px)`;
});

// ---------- the cards that stand in the sack

const cards = new Map();
class Card {
  constructor(shot) {
    this.shot = shot; const [w, h] = fit(shot); this.w = w; this.h = h; this.el = document.createElement('div'); this.el.className = 'card'; const img = this.img = new Image(); img.decoding = 'async'; img.draggable = false; img.alt = ''; img.src = pic(shot.id); this.el.append(img); $('#cards').append(this.el); this.el.style.width = w + 'px'; this.el.style.height = h + 'px';
    this.body = new Body({ x: W / 2, up: -h - 40, r: 0, s: .5 }, () => { dirty = true; }); this.el.addEventListener('click', () => press(this)); this.el.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse' && S.mode === 'home') { this.lift = 1; place(); } }); this.el.addEventListener('pointerleave', () => { if (this.lift) { this.lift = 0; place(); } });
  }
  /** Its feet are at the rim, `up` says how far out it is. */
  draw() { const { x, up, r, s } = this.body.at, y = sack.rim(clamp(x, 0, W)) - up; this.el.style.transform = `translate(${x - this.w / 2}px,${y - this.h}px) rotate(${r}deg) scale(${s})`; this.el.style.visibility = x < -W * .4 || x > W * 1.4 ? 'hidden' : ''; }
  big() { if (this.full || this.shot.wide <= 640 && this.shot.high <= 640) return; this.full = true; const img = new Image(); img.src = pic(this.shot.id, 'full'); img.decode().then(() => { this.img.src = img.src; }, () => {}); }
}
/** How big one is when it stands in the middle. */
function fit({ wide = 16, high = 9 }) { const room = H * (W < 700 ? .655 : .67) - (W < 700 ? H * .15 + 30 : Math.max(104, H * .165)) + 8, k = Math.min(W * (W < 700 ? .74 : .56) / wide, Math.max(120, room) / high); return [Math.round(wide * k), Math.round(high * k)]; }
let wanted = [];
function place(now) {
  if (now) for (const c of cards.values()) { const [w, h] = fit(c.shot); c.w = w; c.h = h; c.el.style.width = w + 'px'; c.el.style.height = h + 'px'; }
  const list = [], small = W < 700;
  if (S.mode === 'home') {
    const n = small ? 5 : 7, some = wanted.slice(0, n), order = [3, 2, 4, 1, 5, 0, 6].filter(i => i < 7).slice(0, some.length), hits = S.typed; some.forEach((shot, i) => { const [w, h] = fit(shot), area = small ? W * W * .062 : Math.min(W * W * .0125, H * H * .036), s = Math.min(Math.sqrt(area / (w * h)), H * .27 / h), spot = order[i] - 3, x = W * .5 + spot * W * (small ? .205 : .118) + Math.sin(i * 7.3) * 6; list.push({ shot, x, r: sack.lean(clamp(x, 0, W)) * 34 + Math.sin(i * 5.1 + 1) * 4, s, up: hits && !i ? Math.min(-h * s * .14, H * .165 - h * s) : -h * s * (hits ? .42 : .52 - .1 * Math.cos(i * 2.3)), z: 10 - i, wait: i * 34 }); });
  } else if (S.mode === 'found') {
    S.found.forEach((shot, i) => { const d = i - S.cur, far = Math.abs(d); if (far > 4) return; const [w, h] = fit(shot), s = d ? Math.min(small ? .5 : .54, H * .3 / h, W * .22 / w) : 1, side = Math.sign(d), [cw] = fit(S.found[S.cur]), step = small ? W * .2 : Math.max(W * .13, 120), x = W / 2 + (d ? side * (cw / 2 + w * s * .5 + (small ? -W * .02 : 34) + (far - 1) * step) : 0) + S.pull * (d ? .8 : 1); list.push({ shot, x, r: d ? sack.lean(clamp(x, 0, W)) * 40 : 0, s, up: d ? -h * s * .12 : -10, z: 20 - far, wait: Math.min(far, 4) * 45 }); });
  }
  const here = new Set(list.map(p => p.shot.id));
  for (const [id, c] of cards) if (!here.has(id)) { if (c.goes) continue; c.goes = true; c.body.go({ up: -c.h * c.body.at.s - 60, s: c.body.at.s * .9 }, { stiff: 190, loose: .95, then: () => { if (c.goes) { c.el.remove(); cards.delete(id); } } }); }
  for (const p of list) {
    let c = cards.get(p.shot.id); const fresh = !c || c.goes; if (!c) { c = new Card(p.shot); cards.set(p.shot.id, c); c.body.put({ x: p.x, up: -c.h * p.s - 50, r: p.r * .3, s: p.s * .86 }); } c.goes = false; c.el.style.zIndex = p.z; const { x, up, r, s } = p, lift = c.lift && S.mode === 'home' ? c.h * s * .16 : 0, to = { x, up: up + lift, r: lift ? r * .4 : r, s: lift ? s * 1.05 : s };
    if (now) c.body.put(to); else c.body.go(to, { wait: fresh ? p.wait : 0, stiff: S.mode === 'found' ? 150 : 210, loose: S.mode === 'found' ? .72 : .62 }); if (fresh && !now && !still.matches) setTimeout(() => sack.push(x, -190, 80), p.wait + 40);
    // Round corners stay as round as they are, however small the card is.
    c.el.style.setProperty('--round', clamp(15 / s, 14, 46) + 'px'); c.el.style.setProperty('--edge', clamp((W < 700 ? 4 : 5) / s, 5, 20) + 'px'); if (S.mode === 'found' && s === 1) c.big();
  }
}
S.pull = 0;
function press(card) { const { shot } = card; if (S.mode === 'found') { const i = S.found.indexOf(shot); if (i !== S.cur) return turn(i - S.cur); open(S.found, i); } else if (S.mode === 'home') open(wanted, wanted.indexOf(shot)); }
/** Shows one as big as it goes, from where it stands. */
export function open(list, i, from) { const c = cards.get(list[i].id); view(list, i, from ?? (c && box(c)), at => { const now = cards.get(list[at].id); if (S.mode === 'found' && S.found === list && at !== S.cur) { S.cur = at; place(true); tell(); } return now && !now.goes ? box(cards.get(list[at].id)) : null; }); }
const box = c => { const { x, up, s } = c.body.at, e = parseFloat(c.el.style.getPropertyValue('--edge')) * s, y = sack.rim(clamp(x, 0, W)) - up; return { x: x - c.w * s / 2 + e, y: y - c.h * s + e, w: c.w * s - 2 * e, h: c.h * s - 2 * e, el: c.el }; };
export function turn(by) { const to = clamp(S.cur + by, 0, S.found.length - 1); if (to === S.cur) { sack.push(W / 2, 90, W * .2); return; } S.cur = to; place(); tell(); buzz(); }


// ---------- things that fly

/** One flies through the air and falls into the sack. Colored ones before there are real ones. */
export function toss({ shot, color, x = W * (.16 + Math.random() * .68), sky = false, size = 1 }) {
  if (still.matches || document.hidden) return; const small = W < 700, el = document.createElement('div'), wide = shot?.wide ?? 90, high = shot?.high ?? 58, k = Math.sqrt((small ? 4300 : 7600) * size * (shot ? 1.7 : 1) / (wide * high)), w = wide * k, h = high * k; el.className = 'card' + (shot ? '' : ' plain'); el.style.cssText = `width:${w}px;height:${h}px;--round:${small ? 11 : 14}px;--edge:${small ? 4 : 5}px;transform-origin:50% 50%`; if (shot) { const img = new Image(); img.src = pic(shot.id); el.append(img); } else el.innerHTML = `<i style="background:${color}"></i>`; $('#cards').append(el);
  let vx = (W / 2 - x) * (sky ? .1 : .28) + (Math.random() - .5) * W * .1, y = sky ? -h - 30 : sack.rim(x) + h * .7, vy = sky ? 60 : -Math.sqrt(2 * 1500 * Math.min(H * .43, sack.rim(x) - h * .3)), r = Math.random() * 60 - 30, vr = (Math.random() < .5 ? -1 : 1) * (sky ? 60 + Math.random() * 120 : 120 + Math.random() * 130), out = sky; if (!sky) sack.push(x, -260, 60);
  each((ms, dt) => { vy += 1500 * dt; x += vx * dt; y += vy * dt; r += vr * dt; const rim = sack.rim(clamp(x, 0, W)); if (y + h / 2 < rim - 4) out = true; el.style.transform = `translate(${x - w / 2}px,${y - h / 2}px) rotate(${r}deg)`; if (out && vy > 0 && y - h * .1 > rim) { if (!el.fell) { el.fell = true; sack.push(x, 330, 74); } if (y - h * .9 > rim) { el.remove(); return false; } } });
}
/** Before anybody is in, they jump the way they do on our website. */
let show = 0; function jumps() { clearInterval(show); let i = 0; const one = () => { if (['door'].includes(S.mode) && !document.hidden) { const c = i++; toss({ color: CARDS[c % 5], x: W * [.2, .34, .62, .47, .78][c % 5] }); } }; show = setInterval(one, 1150); setTimeout(one, 700); }

// ---------- what you write

function write() {
  const text = field.value, small = W < 700, wide = Math.min(W * .88, 1080), pen = write.pen ??= document.createElement('canvas').getContext('2d'); pen.font = '680 100px Hanken'; pen.letterSpacing = '-4.5px'; const long = Math.max(1, pen.measureText(text || L.what).width * 1.03 / 100), found = S.mode === 'found', most = found ? (small ? 32 : 46) : small ? 52 : clamp(H * .125, 48, 104), room = found ? (small ? 74 : 64) : HOME[S.mode]?.() - (small ? 130 : 150) - 40; let big = 0;
  for (let lines = 1; lines <= (text ? 4 : 1); lines++) { const size = Math.min(most, wide * lines * (lines > 1 ? .86 : .98) / long, room / lines / 1.07); if (size > big + 3) big = size; } big = Math.max(big, small ? 20 : 22);
  root.style.setProperty('--big', big.toFixed(1) + 'px'); field.style.height = 'auto'; field.style.height = field.scrollHeight + 'px'; $('#ask').classList.toggle('has', !!text); ghost.textContent = L.what;
  const safe = parseFloat(getComputedStyle(root).getPropertyValue('--top')) || 0, peek = Math.min(H * .15, 120); root.style.setProperty('--at', (found ? safe + (small ? H * .085 : Math.max(62, H * .095)) : Math.max(safe + 90, ((HOME[S.mode]?.() ?? H) - (S.shots.length ? peek : 0) + safe) / 2 + (small ? 6 : 12))) + 'px');
}
/** While you write it already looks at what it knows. */
function live() { S.typed = false; const text = field.value.trim(); let list = text ? rank(S.shots, text).slice(0, 7).map(r => r.shot) : S.shots.slice(0, 7); if (text && list.length) S.typed = true; else if (text) list = []; wanted = list; if (S.mode === 'home') place(); }
field.addEventListener('input', () => { if (field.value.includes('\n')) field.value = field.value.replace(/\n/g, ' '); S.turn++; sack.rummage(false); S.slow = ''; if (S.mode === 'found') go('home'); live(); write(); tell(); });
field.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); if (S.mode === 'found' && field.value.trim() === S.asked) return open(S.found, S.cur); seek(); } });

const clock = d => `${d.toLocaleDateString('en-CA')} ${d.toTimeString().slice(0, 5)}, ${d.toLocaleDateString('en', { weekday: 'long' })}`, iso = t => new Date(t).toLocaleDateString('en-CA');
const late = (job, ms) => Promise.race([job, new Promise((_, no) => setTimeout(no, ms, new Error('late')))]);
/** Looks for it: first what the words mean, then which of the ones that could be it really is it. */
export async function find(text) {
  const now = new Date(); let more = null, sure = false; try { more = await late(invoke('ask', { wish: { do: 'plan', ask: text, now: clock(now) } }), 9000); } catch { /* It can do it alone too. */ }
  if (more) { const own = when(text, now).span; if (own) { more.from = iso(own[0]); more.to = iso(own[1]); } } const ranked = rank(S.shots, text, more, now); let list = ranked.map(r => r.shot); const said = timed(text, now); // A day can be remembered wrong, so the ones from other days stand behind.
  if (list.length < 5) for (const { shot } of rank(S.shots, text, more, now, true)) if (list.length < 7 && !list.includes(shot)) list.push(shot);
 
  const lead = ranked.length > 1 ? ranked[0].score / (ranked[1].score || 1) : 9, clear = lead > 2.2 && ranked[0]?.score > 6 && ranked[0].all; if (more && list.length && !clear) {
    const some = list.slice(0, 16); try { const { best, sure: yes } = await late(invoke('ask', { wish: { do: 'pick', ask: text, now: clock(now), shots: some.map(s => ({ ...(said && { when: clock(new Date(s.time)) }), app: s.seen?.app ?? '', about: s.seen?.about ?? s.name, text: s.seen?.text?.slice(0, 260) ?? '' })) } }), 12000); if (best.length) { const first = best.map(i => some[i]); list = [...first, ...list.filter(s => !first.includes(s))]; sure = yes; } else list = ranked.filter(r => said || r.all).map(r => r.shot); /* It says none of them. Then only the ones that really have those words. */ } catch { /* Then the order it had. */ }
  } else sure = clear;
  return { list: list.slice(0, 24), sure };
}
export async function seek(text = field.value.trim()) {
  if (!text || !S.shots.length) return; const mine = ++S.turn; field.value = text; S.asked = text; if (touch) field.blur(); if (S.mode !== 'home') go('home'); wanted = []; place(); sack.rummage(true); S.slow = 'searching'; write(); tell(); const from = performance.now(), { list, sure } = await find(text); if (S.turn !== mine) return { list, sure };
  const left = 650 - (performance.now() - from); if (left > 0) await pause(left); if (S.turn !== mine) return { list, sure }; sack.rummage(false); S.slow = ''; if (!list.length) { S.slow = 'nothing'; sack.push(W * .4, 260, W * .1); sack.push(W * .6, 260, W * .1); tell(); return { list, sure }; }
  S.found = list; S.sure = sure; S.cur = 0; sack.push(W / 2, -520, W * .16); buzz(); const f = S.found; go('found'); S.found = f; place(); tell(); return { list, sure };
}

// ---------- what the sack says

const LOGO = { Google: '<svg viewBox="0 0 24 24"><path fill="#4285F4" d="M22.560 12.250c0-.780-.070-1.530-.200-2.250H12v4.260h5.920a5.060 5.060 0 0 1-2.200 3.320v2.770h3.570c2.080-1.920 3.270-4.740 3.270-8.100z"/><path fill="#34A853" d="M12 23c2.970 0 5.460-.980 7.280-2.660l-3.570-2.770c-.980.660-2.230 1.060-3.710 1.060-2.860 0-5.290-1.930-6.160-4.530H2.180v2.840A11 11 0 0 0 12 23z"/><path fill="#FBBC05" d="M5.840 14.090a6.600 6.600 0 0 1 0-4.180V7.070H2.180a11 11 0 0 0 0 9.860l3.660-2.840z"/><path fill="#EA4335" d="M12 5.380c1.620 0 3.060.560 4.210 1.640l3.150-3.150A11 11 0 0 0 2.180 7.070l3.660 2.840C6.710 7.310 9.140 5.380 12 5.380z"/></svg>', GitHub: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 1.500a10.500 10.500 0 0 0-3.320 20.470c.530.100.720-.230.720-.500v-1.970c-2.920.640-3.540-1.240-3.540-1.240-.480-1.210-1.170-1.530-1.170-1.530-.950-.650.070-.640.070-.640 1.060.080 1.610 1.080 1.610 1.080.940 1.610 2.460 1.140 3.060.870.100-.680.370-1.140.670-1.400-2.330-.270-4.780-1.170-4.780-5.190 0-1.150.410-2.080 1.080-2.820-.110-.260-.470-1.330.100-2.780 0 0 .880-.280 2.890 1.080a10 10 0 0 1 5.260 0c2-1.360 2.880-1.080 2.880-1.080.580 1.450.220 2.520.110 2.780.670.740 1.080 1.670 1.080 2.820 0 4.030-2.460 4.920-4.800 5.180.380.330.710.960.710 1.940v2.880c0 .280.190.610.720.500A10.500 10.500 0 0 0 12 1.500z"/></svg>' };
export function date(t) { const d = new Date(t), now = new Date(), days = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()) - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 864e5), hour = d.toLocaleTimeString(tongue, { hour: 'numeric', minute: '2-digit' }), up = s => s[0].toUpperCase() + s.slice(1); return [days === 0 ? L.today : days === 1 ? L.yesterday : days < 7 ? up(d.toLocaleDateString(tongue, { weekday: 'long' })) : up(d.toLocaleDateString(tongue, { day: 'numeric', month: 'long', ...(d.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }) })), hour]; }
/** What you can do with one. */
export function does(shot, kind = 'small quiet') {
  const row = document.createElement('div'); row.className = 'row'; row.append(phone ? pill(line('share') + L.share, () => invoke('share', { id: shot.id }).catch(e => toast(said(e))), kind.replace(' quiet', '')) : pill(line('copy') + L.copy, () => copy(shot), kind.replace(' quiet', '')));
  if (shot.seen?.text) row.append(pill(line('text') + L.words, () => words(shot.seen.text), kind)); if (!phone) row.append(pill(line('folder') + L.folder, () => invoke('show', { id: shot.id }).catch(e => toast(said(e))), kind)); return row;
}
export async function words(text) { try { await (phone ? invoke('words', { text }) : navigator.clipboard.writeText(text)); toast(L.copied); buzz(); } catch { toast(said('That didn’t work.')); } }
export async function copy(shot) {
  try { const img = new Image(); img.crossOrigin = 'anonymous'; img.src = pic(shot.id, 'full'); await img.decode(); const c = Object.assign(document.createElement('canvas'), { width: img.naturalWidth, height: img.naturalHeight }); c.getContext('2d').drawImage(img, 0, 0); const blob = new Promise(r => c.toBlob(r, 'image/png')); await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]); toast(L.copied); } catch (e) { toast(said('That didn’t work.')); }
}
let told = ''; export function tell(force) {
  const parts = [], n = S.shots.length, left = waiting().length, { mode } = S; let key = mode;
  if (mode === 'door') { if (S.slow === 'browser') parts.push(make('p', L.waiting), row(pill(L.stop, () => { invoke('sign_in_stop'); S.slow = ''; tell(); }, 'quiet'))); else parts.push(make('p', phone ? L.door.replace('. ', '.\n') : L.door), row(...['Google', 'GitHub'].map(w => pill(LOGO[w] + w, () => enter(w.toLowerCase()))))); key += S.slow; }
  else if (mode === 'may') { const no = S.allowed === 'no' && (S.asked || S.settings.may); parts.push(make('p', no ? L.noaccess : L.may), make('small', phone ? L.mayPhone : L.mayPC), row(pill(bag() + (no ? L.allow : L.fill), fill))); key += no; }
  else if (mode === 'home') {
    if (S.slow === 'searching') { parts.push(make('p', L.searching)); key += 's'; }
    else if (S.slow === 'nothing') { parts.push(make('p', L.nothing), make('small', left ? L.more(left) : L.again)); key += 'n' + S.asked; }
    else if (S.slow === 'sure' && n) { parts.push(...question()); key += '?' + n; }
    else if (S.gone && (!n || S.gone.open)) { parts.push(...after()); key += 'g' + S.gone.open; }
    else if (!n) { parts.push(make('p', S.allowed === 'some' ? L.some : L.empty), make('small', L.emptyPC)); if (S.allowed === 'some') parts.push(row(pill(L.all, fill, 'small'))); key += '0'; }
    else { const note = left && S.stuck ? (S.stuck === 'enough' ? L.enough : L.cant) : left ? L.looked(n - left, n) : ''; key += 'x' + (S.stuck ?? '') + (left ? 1 : 0); const small = make('small', note, { className: 'note' }); parts.push(make('p', L.n(n), { className: 'count' }), small, row(pill(bag() + L.inside, () => go('inside')), pill(L.clear, ask, 'quiet'))); if (told === key && !force) { const count = say.querySelector('.count'); if (count) { count.textContent = L.n(n); say.querySelector('.note').textContent = note; return; } told = ''; } }
  } else if (mode === 'found') { const shot = S.found[S.cur]; if (!shot) return; const [d, h] = date(shot.time), p = make('p', d + ' '); p.append(make('span', h)); p.lastChild.style.opacity = .55; const about = shot.seen?.about ?? ''; if (!S.sure) parts.push(make('small', S.found.length > 1 ? L.guess : L.guess1, { className: 'guess' })); parts.push(p); if (about) parts.push(make('small', about, { className: 'about' })); parts.push(does(shot)); key += shot.id + about; }
  floor(); if (key === told && !force) return; told = key; clearTimeout(loud); const put = () => { say.classList.remove('leaves'); say.replaceChildren(...parts); }; if (say.childElementCount) { say.classList.add('leaves'); loud = setTimeout(put, 150); } else put();
}
const row = (...all) => { const r = document.createElement('div'); r.className = 'row'; r.append(...all); return r; };
function floor() { const y = HOME[S.mode]?.() ?? H; root.style.setProperty('--floor', Math.min(y + (S.mode === 'found' ? (W < 700 ? 98 : clamp(H * .085, 54, 86)) : W < 700 ? 104 : clamp(H * .165, 82, 170)), H - (S.mode === 'found' ? 160 : 190)) + 'px'); }
let gone; export function toast(text) { if (!text) return; const t = $('#toast'); t.textContent = text; t.classList.add('on'); clearTimeout(gone); gone = setTimeout(() => t.classList.remove('on'), 2300); }

// ---------- coming in

async function enter(provider) { S.slow = 'browser'; tell(); try { S.account = await invoke('sign_in', { provider }); S.slow = ''; clearInterval(show); S.settings.may ? home() : go('may'); buzz(); } catch (e) { S.slow = ''; tell(); toast(said(e)); } }
/** You said yes. All of them come falling, and then it starts to look. */
async function fill() {
  if (phone) { S.allowed = await invoke('allow').catch(() => 'no'); S.asked = true; if (S.allowed === 'no') return tell(true); } S.settings.may = true; await invoke('set', { name: 'may', value: true }).catch(() => {}); await refresh(true);
  // Right after the yes Android can still say that there is nothing. So it asks again.
  if (phone && !S.shots.length) { for (let i = 0; i < 5 && !S.shots.length; i++) { await pause(300); await refresh(true); } for (const ms of [4000, 12000]) setTimeout(() => refresh(), ms); }
  const first = S.shots.slice(0, 26); clearInterval(show); $('#say').classList.add('leaves'); if (first.length && !still.matches) { first.forEach((shot, i) => setTimeout(() => toss({ shot, sky: true, x: W * (.12 + .76 * ((i * .618 + .3) % 1)) }), 90 + i * 85)); await pause(first.length * 85 + 1150); } S.met = false; await tween(420, k => { born = 1 - k; dirty = true; }); S.met = true; home();
}
/** Back to before it knew you. */
export function unmeet() { S.met = false; born = 1; field.value = ''; S.slow = ''; }
function home() { S.met = true; live(); go('home'); look(); }
export const color = key => { const c = COLORS[key] ?? COLORS.peach; sack.color = c; for (const k of ['sky', 'sack', 'fold', 'string', 'ink']) root.style.setProperty('--' + k, c[k]); dirty = true; bars(S.mode === 'inside'); };

/** Gets the list again. What is new falls in. */
async function refresh(quiet) {
  const said = await invoke('shots').catch(() => null); if (!said) return; if (S.held) said.shots = said.shots.filter(s => !S.held.has(s.id)); const was = new Map(S.shots.map(s => [s.id, s])), fresh = []; S.shots = said.shots.map(s => { s.time = taken(s.name, s.time); const old = was.get(s.id); if (old) { Object.assign(old, s, { seen: s.seen ?? old.seen }); return old; } fresh.push(s); return s; }).sort((a, b) => b.time - a.time); S.folders = said.folders ?? S.folders; if (said.allowed) S.allowed = said.allowed;
  if (!quiet && was.size + fresh.length && S.settings.may) { fresh.slice(0, 6).forEach((shot, i) => setTimeout(() => toss({ shot, sky: true }), i * 130)); if (S.shots.length) S.gone = S.gone?.open ? S.gone : null; if (S.mode === 'home' && !field.value.trim()) setTimeout(() => { live(); write(); tell(); }, fresh.length ? 900 : 0); if (S.mode === 'inside') wall(); look(); } dirty = true;
}
export { refresh };

/** Looks at the ones it hasn't looked at, the newest first, one after the other. */
let looking = false; async function look() {
  if (looking || !S.account || !S.settings.may) return; looking = true; let wait = 0; const tried = new Map();
  try { while (S.account) {
    const shot = waiting().find(s => (tried.get(s.id) ?? 0) < 2); if (!shot) break; if (wait) { await new Promise(r => setTimeout(r, wait)); wait = 0; }
    try { shot.seen = await invoke('look', { id: shot.id }); S.stuck = null; if (S.mode === 'home' && !field.value && !S.slow) { toss({ shot, size: .9 }); tell(); } if (S.mode === 'found' && S.found[S.cur] === shot) tell(); await new Promise(r => setTimeout(r, 350)); }
    catch (e) { const why = String(e); if (why === 'enough') { S.stuck = 'enough'; tell(); setTimeout(look, 36e5); break; } if (why === 'notyet') { S.stuck = 'cant'; tell(); setTimeout(look, 9e5); break; } if (why === 'busy' || why === 'No internet.') { look.slow = Math.min((look.slow ?? 7500) * 2, 3e5); wait = look.slow; if (look.slow > 3e4) { S.stuck = 'cant'; tell(); } continue; } if (why === 'Sign in first.') break; tried.set(shot.id, (tried.get(shot.id) ?? 0) + 1); }
    look.slow = 7500;
  } } finally { looking = false; }
}

// ---------- hands and keys

export function back() {
  if (!$('#view').hidden && view()) return true; if (S.mode === 'inside' || S.mode === 'tags') { if (field.value) { field.value = ''; live(); } return go('home'), true; } if (S.mode === 'fresh' || S.mode === 'clear') return true; if (S.mode === 'home' && S.slow === 'sure') { S.slow = ''; tell(); return true; } if (S.mode === 'found' || S.mode === 'home' && field.value) { S.turn++; sack.rummage(false); S.slow = ''; field.value = ''; live(); if (S.mode === 'found') go('home'); else { place(); write(); tell(); } return true; } if (phone) invoke('leave'); return false;
}
$('#back').onclick = back; $('#bow').onclick = () => { sack.bow.v += 9; sack.push(W * .73, 300, 120); setTimeout(() => go('tags'), 90); };
addEventListener('keydown', e => {
  if (e.key === 'Escape') { e.preventDefault(); return back(); } if (!$('#view').hidden) return; const mod = e.ctrlKey || e.metaKey; if (mod && e.key === ',') { e.preventDefault(); if (S.mode === 'tags') back(); else if (['home', 'found', 'inside'].includes(S.mode)) go('tags'); return; }
  if (S.mode === 'found') { const by = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 1, ArrowUp: -1 }[e.key], end = field.selectionStart === field.value.length; if (by && (document.activeElement !== field || end && by > 0 || end && S.cur > 0)) { e.preventDefault(); return turn(by); } if (mod && e.key === 'c' && String(getSelection()) === '' && field.selectionStart === field.selectionEnd) { e.preventDefault(); return copy(S.found[S.cur]); } }
  if (['home', 'found', 'inside', 'tags'].includes(S.mode) && !mod && !e.altKey && e.key.length === 1 && document.activeElement !== field && !e.target.closest?.('button') && e.key !== ' ') { if (S.mode === 'inside' || S.mode === 'tags') go('home'); field.disabled = false; field.focus({ preventScroll: true }); }
});
let rolled = 0, lately = 0; addEventListener('wheel', e => { if (!$('#view').hidden || e.ctrlKey) return; if (e.timeStamp - lately > 220) rolled = 0; lately = e.timeStamp; if (rolled === null) return; const by = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY; if (S.mode === 'inside') { if ($('#inside').scrollTop > 0 || e.deltaY > 0) { rolled = 0; return; } } rolled += by; if (Math.abs(rolled) < 50) return; const up = rolled > 0; rolled = null; if (S.mode === 'found') turn(up ? 1 : -1); else if (S.mode === 'home' && up && S.shots.length) go('inside'); else if (S.mode === 'inside' && !up) back(); }, { passive: true });
// A finger pulls the row to the side, the sack up, and the inside back down.
let hold = null; const stage = [$('#stage'), say]; for (const e of [...stage, $('#inside')]) e.addEventListener('pointerdown', d => { if (d.pointerType === 'mouse' && S.mode !== 'found' || d.button || d.target.closest('.pill, .about')) return; hold = { x: d.clientX, y: d.clientY, id: d.pointerId, way: '', t: d.timeStamp, top: $('#inside').scrollTop }; });
addEventListener('pointermove', e => { if (!hold || e.pointerId !== hold.id) return; const x = e.clientX - hold.x, y = e.clientY - hold.y; if (!hold.way) { if (Math.hypot(x, y) < 9) return; hold.way = Math.abs(x) > Math.abs(y) ? 'x' : 'y'; } if (S.mode === 'found' && hold.way === 'x') { S.pull = x * (S.cur === 0 && x > 0 || S.cur === S.found.length - 1 && x < 0 ? .3 : 1); place(true); } else if (S.mode === 'home' && hold.way === 'y' && S.shots.length) { top.end(); top.put({ y: Math.max(HOME.home() + Math.min(y, 60) * (y < 0 ? 1 : .4), -20) }); } });
const free = e => { if (!hold || e.pointerId !== hold.id) return; const { way, x, y, t, top: from } = hold, dx = e.clientX - x, dy = e.clientY - y, fast = 1000 / Math.max(40, e.timeStamp - t); hold = null; if (!way) return; addEventListener('click', c => { c.stopPropagation(); c.preventDefault(); }, { capture: true, once: true }); setTimeout(() => dispatchEvent(new Event('click')), 0); if (S.mode === 'found' && way === 'x') { S.pull = 0; if (Math.abs(dx) > W * .16 || Math.abs(dx * fast) > 420) { const to = clamp(S.cur - Math.sign(dx), 0, S.found.length - 1); if (to !== S.cur) { S.cur = to; tell(); buzz(); } } place(); } else if (S.mode === 'home' && way === 'y') { if (dy < -H * .14 || dy * fast < -700) go('inside'); else top.go({ y: HOME.home() }, { stiff: 160, loose: .7 }); } else if (S.mode === 'inside' && way === 'y' && from <= 0 && dy > 70) back(); };
addEventListener('pointerup', free); addEventListener('pointercancel', free);
let mouse = 0; addEventListener('pointermove', e => { if (e.pointerType !== 'mouse' || still.matches) return; const rim = sack.rim(e.clientX), was = mouse; mouse = e.clientY; if (Math.abs(e.clientY - rim) < 26 && was) sack.push(e.clientX, clamp((e.clientY - was) * 5, -120, 120), 60); });
for (const b of document.querySelectorAll('[data-win]')) b.onclick = () => window.__TAURI__.window?.getCurrentWindow()[{ minimize: 'minimize', toggle_maximize: 'toggleMaximize', close: 'close' }[b.dataset.win]]();

// ---------- the beginning

addEventListener('resize', measure); addEventListener('visibilitychange', () => { dirty = true; });
listen('changed', () => refresh()); listen('back', back); listen('rest', () => {}); listen('allowed', e => { S.allowed = e.payload; refresh(); }); listen('typing', e => { if (e.payload && S.mode === 'inside') go('home'); });
listen('account', () => { S.account = null; field.value = ''; S.slow = ''; if (!['door', 'fresh'].includes(S.mode)) { S.met = false; born = 1; go('door'); jumps(); } });
listen('chain', async ({ payload: { id, ask } }) => { let out = []; try { if (S.settings.may) { const { list } = S.mode === 'home' || S.mode === 'found' ? await seek(ask) ?? { list: [] } : await find(ask); out = list.slice(0, 8).map(s => s.id); } } catch { /* Then nothing. */ } invoke('chained', { id, found: out }); });

const facts = await invoke('start'); speak(facts.portuguese); Object.assign(S, { settings: facts.settings ?? {}, account: facts.account, version: facts.version, folders: facts.folders ?? [], allowed: facts.allowed }); S.shots = (facts.shots ?? []).map(s => ({ ...s, time: taken(s.name, s.time) })).sort((a, b) => b.time - a.time); color(S.settings.color); field.ariaLabel = L.what; $('#bow').ariaLabel = L.settings; $('#back').ariaLabel = L.back; const [low, high, shut] = document.querySelectorAll('[data-win]'); low.ariaLabel = L.min; high.ariaLabel = L.max; shut.ariaLabel = L.close;
await document.fonts.load('680 50px Hanken').catch(() => {}); measure(); top.put({ y: H + 60 }); const leave = facts.updated && !still.matches ? arrive() : null; if (leave) { await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); invoke('shown'); await leave(); } if (S.account && S.settings.may && S.allowed !== 'no') { S.met = true; live(); go('home'); look(); } else { go(S.account ? 'may' : 'door'); tween(1500, k => { born = k; dirty = true; }, { wait: 350, ease: k => k }).then(() => { born = 1; }); jumps(); } if (facts.updated) toast(L.version(S.version));
requestAnimationFrame(() => requestAnimationFrame(() => invoke('shown'))); setTimeout(check, 3000); setInterval(check, 3 * 36e5); window.app = { S, sack, go, seek, find, turn, back, open, refresh, toss, field, cards, place, look, check };
