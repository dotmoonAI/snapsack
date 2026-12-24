// Empties the sack. It shakes, it holds its breath, and then everything you have flies out.
import { buzzed, go, live, place, refresh, sack, sky, tell, toast, toss, top } from './app.js';
import { $, S, invoke, make, phone, pic, pill } from './base.js';
import { clamp, each, pause, still, tween } from './spring.js';
import { L, said, tongue } from './say.js';
const GRACE = 9000, MANY = 48; let timer = 0;

/** What it says before, and after. Nothing is gone with one press. */
export function ask() { S.slow = 'sure'; sack.push(innerWidth / 2, -240, innerWidth * .2); tell(); }
export function question() {
  const n = S.shots.length, from = [...new Set(S.folders.filter(f => f.on).map(f => f.name))], row = make('div', '', { className: 'row' });
  row.append(pill(L.empty1, empty), pill(L.keep, () => { S.slow = ''; tell(); }, 'quiet')); return [make('p', L.emptyAsk(n)), make('small', L.emptyFrom(from.slice(0, 3), from.length - 3, phone)), row];
}
export function after() {
  const { n, open } = S.gone, parts = [make('p', L.gone), make('small', L.binned(n, phone, !open || phone))]; if (!open) return parts;
  const row = make('div', '', { className: 'row' }), b = pill(L.bring, bring, 'fuse'); b.style.setProperty('--long', GRACE + 'ms'); b.style.setProperty('--since', S.gone.at - performance.now() + 'ms'); if (phone) b.classList.remove('fuse'); row.append(b); return [...parts, row];
}

/** Really does it. On a computer the files only move when you had time to change your mind. */
async function empty() {
  if (S.mode !== 'home' || !S.shots.length) return; const all = [...S.shots], ids = all.map(s => s.id); S.slow = '';
  // Get the pictures first, because soon nobody can ask for them anymore.
  const flies = all.slice(0, MANY).map(shot => { const img = new Image(); img.src = pic(shot.id); return { shot, img, there: img.decode().catch(() => {}) }; }); await Promise.race([Promise.all(flies.map(f => f.there)), pause(1500)]);
  if (phone) { let yes = false; try { yes = await invoke('clear', { ids }); } catch (e) { toast(said(e)); } if (!yes) return tell(true); }
  S.held = new Set(ids); S.gone = { n: all.length, all, open: true, at: 0 }; S.shots = []; go('clear'); await drama(flies, all.length); if (S.mode !== 'clear') return;
  S.gone.at = performance.now(); go('home'); live(); clearTimeout(timer); timer = setTimeout(() => gone(ids), GRACE);
}
async function gone(ids) {
  if (!phone) try { await invoke('clear', { ids }); } catch (e) { toast(said(e)); } if (S.gone) S.gone.open = false; S.held = null; await refresh(true); if (S.shots.length) { S.gone = null; live(); place(); } tell(true);
}
/** You changed your mind: they all come falling back. */
async function bring() {
  if (!S.gone?.open) return; const { all } = S.gone; if (phone) { let yes = false; try { yes = await invoke('unclear', { ids: all.map(s => s.id) }); } catch (e) { toast(said(e)); } if (!yes) return; }
  clearTimeout(timer); S.held = null; S.gone = null; S.shots = all; if (phone) await refresh(true); all.slice(0, 20).forEach((shot, i) => setTimeout(() => toss({ shot, sky: true, x: innerWidth * (.12 + .76 * ((i * .618 + .3) % 1)) }), i * 70)); tell(true); await pause(still.matches ? 0 : Math.min(all.length, 20) * 70 + 700); if (S.mode === 'home') { live(); go('home'); }
}

async function drama(flies, n) {
  const W = innerWidth, H = innerHeight, num = $('#count'), show = v => { num.textContent = Math.round(v).toLocaleString(tongue); }; num.hidden = false; show(n); num.style.opacity = 0;
  if (still.matches) { show(0); num.style.opacity = 1; await pause(500); num.hidden = true; return; }
  // It holds its breath. The string pulls tight and everything starts to shake.
  const stage = $('#stage'); let shake = 0; const stop = each(ms => { stage.style.transform = shake ? `translate(${Math.sin(ms * .071) * shake}px,${Math.cos(ms * .093) * shake * .6}px)` : ''; });
  tween(300, k => { num.style.opacity = k; }); top.go({ y: H * .47 }, { stiff: 26, loose: .9 }); await tween(1350, k => { shake = k * k * 7; sack.bow.pull = k; sack.push(W * (.3 + Math.random() * .4), (Math.random() - .5) * 260 * k, W * .08); }, { ease: k => k }); await pause(170);
  // Out.
  buzzed(); shake = 0; tween(420, k => { shake = (1 - k) * 13; }); sack.bow.pull = 0; sack.bow.v += 14; sack.push(W / 2, 1100, W * .3); top.go({ y: H * .76 }, { stiff: 210, loose: .4 });
  const last = flies.length > 3 ? flies.pop() : null, gap = clamp(1500 / flies.length, 26, 170), left = last ? 1 : 0, whole = gap * flies.length + 250; flies.forEach((f, i) => setTimeout(() => fly(f, i), i * gap));
  await tween(whole, k => show(n - (n - left) * k), { ease: k => k }); await pause(850);
  if (last) { // One was still stuck in there.
    sack.push(W / 2, 260, 90); await pause(330); sack.push(W / 2, 300, 90); await pause(420); show(0); fly(last, 0, true); await pause(1150);
  }
  top.go({ y: H * .84 }, { stiff: 90, loose: .5 }); await pause(520); stop(); stage.style.transform = ''; await tween(260, k => { num.style.opacity = 1 - k; }); num.hidden = true;
}
/** One of them flies out, higher than the window, and falls down in front of everything. */
function fly({ shot, img }, i, lazy) {
  const W = innerWidth, H = innerHeight, small = W < 700, k = Math.sqrt((small ? 9000 : 21000) / (shot.wide * shot.high)), w = shot.wide * k, h = shot.high * k, el = make('div', '', { className: 'card' }); el.style.cssText = `width:${w}px;height:${h}px;--round:${small ? 11 : 14}px;--edge:${small ? 4 : 5}px;transform-origin:50% 50%`; el.append(img); $('#cards').append(el);
  const side = lazy ? .25 : ((i * .618 + .31) % 1 - .5) * 2, pull = lazy ? 1250 : 1900; let x = W / 2 + side * W * .07, y = sack.rim(x) + h * .5, vx = side * W * (lazy ? .2 : .62), vy = -Math.sqrt(2 * pull * H * (lazy ? .3 : .55 + ((i * .37) % 1) * .4)), r = side * 25, vr = side * 190 + (i % 2 ? 90 : -90), s = .35, big = lazy ? 1 : .8 + ((i * .73) % 1) * .9, front = false; sack.push(x, lazy ? -300 : -240, 80);
  each((ms, dt) => { vy += pull * dt; x += vx * dt; y += vy * dt; r += vr * dt; s += (big - s) * (1 - Math.exp(-dt * 4.5)); if (!front && vy > 0) { front = true; sky.append(el); } el.style.transform = `translate(${x - w / 2}px,${y - h / 2}px) rotate(${r}deg) scale(${s})`; if (y - h > H) { el.remove(); return false; } });
}
