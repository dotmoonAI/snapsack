// Inside the sack: everything you ever took, month by month. Only what you can see is really there.
import { open } from './app.js';
import { $, S, buzz, pic } from './base.js';
import { L, tongue } from './say.js';
const room = $('#inside'), world = $('#wall'); let rows = [], heads = [], here = new Map(), list = [], shutting = 0;
/** Works out where everything goes. Each row is as wide as the window. */
export function wall() {
  const W = innerWidth, small = W < 700, side = small ? 12 : Math.max(26, W * .035), gap = small ? 7 : 12, wide = Math.min(W, 1700) - 2 * side, tall = small ? 158 : 190; list = S.shots; rows = []; heads = []; let y = small ? 72 + (parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--top')) || 0) : 86, month = '', line = [], sum = 0; world.style.width = wide + 'px'; world.style.marginLeft = (W - wide) / 2 + 'px';
  const put = last => { if (!line.length) return; const h = last ? Math.min(tall, (wide - gap * (line.length - 1)) / sum) : (wide - gap * (line.length - 1)) / sum; let x = 0; for (const i of line) { const w = ratio(list[i]) * h; rows.push({ i, x, y, w, h }); x += w + gap; } y += h + gap; line = []; sum = 0; };
  list.forEach((shot, i) => { const d = new Date(shot.time), key = d.getFullYear() + '-' + d.getMonth(); if (key !== month) { put(true); if (month) y += small ? 26 : 38; month = key; const name = d.toLocaleDateString(tongue, { month: 'long' }); heads.push({ y, name: name[0].toUpperCase() + name.slice(1), year: d.getFullYear() === new Date().getFullYear() ? '' : d.getFullYear() }); y += small ? 46 : 66; } line.push(i); sum += ratio(shot); if (sum * tall + gap * (line.length - 1) >= wide) put(); }); put(true);
  world.style.height = y + 60 + 'px'; world.querySelectorAll('h2').forEach(h => h.remove()); for (const h of heads) { const e = document.createElement('h2'), s = document.createElement('span'); e.textContent = h.name + ' '; s.textContent = h.year; e.append(s); e.style.top = h.y + 'px'; world.append(e); } for (const [, e] of here) e.remove(); here = new Map(); draw();
}
const ratio = ({ wide = 16, high = 9 }) => Math.min(3, Math.max(.44, wide / high));
function draw() {
  const a = room.scrollTop - 500, b = room.scrollTop + innerHeight + 700, want = new Set(); let lo = 0, hi = rows.length; while (lo < hi) { const m = lo + hi >> 1; if (rows[m].y + rows[m].h < a) lo = m + 1; else hi = m; }
  for (let n = lo; n < rows.length && rows[n].y < b; n++) { const { i, x, y, w, h } = rows[n], shot = list[i]; want.add(shot.id); if (here.has(shot.id)) continue; const e = document.createElement('button'), img = new Image(); e.style.cssText = `left:${x}px;top:${y}px;width:${w}px;height:${h}px`; e.ariaLabel = shot.seen?.about ?? shot.name; img.decoding = 'async'; img.draggable = false; img.alt = ''; img.onload = () => img.classList.add('here'); img.src = pic(shot.id); e.append(img); e.onclick = () => { buzz(); open(S.shots, S.shots.indexOf(shot), spot(e)); }; world.append(e); here.set(shot.id, e); }
  for (const [id, e] of here) if (!want.has(id)) { e.remove(); here.delete(id); }
}
const spot = e => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, el: e }; };
/** Where one of them is, so that it can go back there. */
export function find(shot) { const n = rows.find(r => list[r.i] === shot); if (!n) return null; if (n.y < room.scrollTop + 60 || n.y + n.h > room.scrollTop + innerHeight - 20) { room.scrollTop = n.y - innerHeight / 2 + n.h / 2; draw(); } const e = here.get(shot.id); return e ? spot(e) : null; }
let soon = 0; room.addEventListener('scroll', () => { soon ||= requestAnimationFrame(() => { soon = 0; draw(); }); }, { passive: true });
export function inside(on) { clearTimeout(shutting); if (on) { room.hidden = false; room.scrollTop = 0; wall(); shutting = setTimeout(() => room.classList.add('on'), 170); } else { room.classList.remove('on'); shutting = setTimeout(() => { room.hidden = true; for (const [, e] of here) e.remove(); here.clear(); }, 260); } }
