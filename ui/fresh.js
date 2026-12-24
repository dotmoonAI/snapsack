// A new version of Snapsack. Its button hangs on the string. Pull it, the sack covers everything and fills up, and the new one opens inside of it.
import { go, sack, toast, top } from './app.js';
import { $, S, bars, invoke, listen, phone } from './base.js';
import { MARK } from './sack.js';
import { each, pause, still, tween } from './spring.js';
import { L, said } from './say.js';
const tag = $('#fresh'), cover = $('#cover'); let version = null, a = 0, v = 0, drop = 1, busy = false, wave = null, level = 0, aim = 0;
tag.onclick = () => renew();
export const newer = () => version;
export async function check() { if (busy) return; const v = await invoke('newest').catch(() => null); if (!v || v === version) return; version = v; tag.lastElementChild.textContent = L.get; tag.ariaLabel = L.update(v); drop = 1; tag.hidden = S.mode !== 'home'; }
/** Follows the string, a bit late, the way things that hang do. */
export function hang(dt) {
  const on = !!version && S.mode === 'home' && !busy; if (tag.hidden === on) { tag.hidden = !on; if (on) drop = 1; } if (!on) return; dt = Math.min(dt, .04);
  const x = innerWidth * (innerWidth < 700 ? .17 : .16), [px, py] = sack.thread(x); if (still.matches) { drop = 0; a = 0; } else { drop *= Math.exp(-dt * 6); v += (-a * 38 - v * 2.6 + sack.wave(x) * .05 + Math.sin(sack.t * 1.2) * .12) * dt; a += v * dt; } tag.style.transform = `translate(${px}px,${py - drop * 60}px) rotate(${a + sack.lean(x) * .25}rad)`; tag.style.opacity = 1 - drop;
}
function water() {
  cover.hidden = false; cover.innerHTML = `<svg viewBox="12 4 230 240"><defs><clipPath id="deep"><path/></clipPath></defs><path class="skin" fill-rule="evenodd" d="${MARK}"/><path class="full" fill-rule="evenodd" clip-path="url(#deep)" d="${MARK}"/></svg>`; const path = cover.querySelector('clipPath path'); wave?.();
  wave = each((ms, dt) => { level += (aim - level) * (1 - Math.exp(-dt * 5)); const y = 236 - level * 226, high = 6 * Math.sin(Math.PI * Math.min(1, level)) + .01; let d = `M0 250V${y}`; for (let x = 0; x <= 256; x += 16) d += `L${x} ${y + Math.sin(x * .045 + ms * .0052) * high + Math.sin(x * .021 - ms * .0034) * high * .7}`; path.setAttribute('d', d + 'V250Z'); });
}
const hop = () => cover.firstElementChild.animate([{ transform: 'none' }, { transform: 'scale(1.1,.88)', offset: .22 }, { transform: 'translateY(-26px) scale(.95,1.08)', offset: .5 }, { transform: 'scale(1.05,.95)', offset: .78 }, { transform: 'none' }], { duration: still.matches ? 0 : 560, easing: 'cubic-bezier(.3,.7,.3,1)' }).finished;
listen('far', ({ payload }) => { if (busy) aim = Math.max(aim, .04 + payload * .92); });
export async function renew() {
  if (busy || !version) return; v += 7; sack.push(innerWidth * .16, 320, 110); if (phone) return invoke('renew').catch(e => toast(said(e)));
  busy = true; level = 0; aim = .04; await pause(140); go('fresh'); water(); tween(380, k => { cover.style.opacity = k; }, { wait: 260 }); const least = pause(1900);
  try { await invoke('renew'); await least; aim = 1.02; await pause(750); await hop(); await invoke('reopen'); }
  catch (e) { toast(said(e)); await leave(); busy = false; go(!S.account ? 'door' : S.settings.may ? 'home' : 'may'); }
}
async function leave() { await tween(240, k => { cover.style.opacity = 1 - k; }); wave?.(); wave = null; cover.hidden = true; cover.replaceChildren(); }
/** The new version starts just the way the old one ended. */
export function arrive() { go('fresh'); top.end(); top.put({ y: top.to.y }); level = aim = 1.02; water(); cover.style.opacity = 1; return async () => { await pause(420); await hop(); await leave(); }; }
