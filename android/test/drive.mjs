// Uses Snapsack on an emulator the way a person would: a real finger, a real keyboard, real screenshots.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const adb = (...a) => execFileSync('adb', a, { maxBuffer: 1 << 26, timeout: 120_000 }), sh = line => String(adb('shell', line)).trim(), wait = ms => new Promise(r => setTimeout(r, ms));
const APP = 'com.dotmoon.snapsack', SHOTS = '../../tests/shots/'; mkdirSync('pictures', { recursive: true });
let n = 0, bad = 0;
const picture = name => writeFileSync(`pictures/${String(++n).padStart(2, '0')}-${name}.png`, adb('exec-out', 'screencap', '-p'));
const check = (name, good, more = '') => { console.log(good ? '  ok  ' : ' BAD  ', name, good ? '' : more); if (!good) bad++; };
async function until(what, ask, ms = 25_000) { const end = Date.now() + ms; let last; while (Date.now() < end) { try { if ((last = await ask())) return last; } catch (e) { last = e.message; } await wait(120); } throw new Error(`never happened: ${what} (${JSON.stringify(last)})`); }
const step = async (name, go) => { try { await go(); check(name, true); } catch (e) { check(name, false, e.message); try { picture('bad-' + name.replace(/\W+/g, '-')); } catch {} } };
const is = (a, b) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${JSON.stringify(a)} is not ${JSON.stringify(b)}`); };

// ---- screenshots, with the names that phones give them
const about = JSON.parse(readFileSync(SHOTS + 'seen.json', 'utf8')), desk = mkdtempSync(join(tmpdir(), 'shots-')), stamp = days => { const d = new Date(Date.now() - days * 864e5), two = v => String(v).padStart(2, '0'); return `${d.getFullYear()}${two(d.getMonth() + 1)}${two(d.getDate())}-${two(d.getHours())}${two(d.getMinutes())}${two(d.getSeconds())}`; };
function put(name, days, to = 'Pictures/Screenshots') { const end = name === 'code' ? 'png' : 'jpg', file = join(desk, `Screenshot_${stamp(days)}_${name}.${end}`); copyFileSync(`${SHOTS}${name}.${end}`, file); sh(`mkdir -p /sdcard/${to}`); adb('push', file, `/sdcard/${to}/`); }
const scan = () => sh('content call --method scan_volume --uri content://media --arg external_primary');
put('code', 1); put('ana', 7); put('map', 9); put('shoes', 20); put('ticket', 3, 'DCIM/Camera');
// Right after it starts, Android can forget to look at new files. Nobody can find what Android itself doesn't know.
const known = () => (sh('content query --uri content://media/external/images/media --projection _display_name').match(/Screenshot_/g) ?? []).length;
for (let i = 0; i < 30 && known() < 5; i++) { scan(); await wait(1500); } console.log(`Android knows ${known()} pictures`);

// ---- the server: who you are, and what is on a screenshot. The newest comes first.
const seen = { looked: [], wishes: [] }, order = ['code', 'ana', 'map', 'shoes', 'wifi']; let broken = '';
createServer((ask, answer) => { const url = new URL(ask.url, 'http://x'); let body = ''; ask.on('data', d => body += d).on('end', () => {
  const json = (what, code = 200) => { answer.writeHead(code, { 'content-type': 'application/json' }); answer.end(JSON.stringify(what)); };
  if (url.pathname === '/auth/v1/authorize') { seen.authorize = ask.url; answer.writeHead(302, { location: `${url.searchParams.get('redirect_to')}?code=abc` }); return answer.end(); }
  if (url.pathname === '/functions/v1/snapsack') {
    const wish = JSON.parse(body); if (ask.headers.authorization !== 'Bearer a') return json({ error: 'signin' }, 401); if (broken) return json({ error: broken }, 503);
    if (wish.do === 'look') { if (!wish.picture.startsWith('data:image/jpeg;base64,/9j/')) return json({ error: 'picture' }, 400); seen.looked.push(wish.picture.length); return json(about[order[seen.looked.length - 1]] ?? { about: 'Something else', text: '', app: '', kind: 'other', people: [], words: [] }); }
    seen.wishes.push(wish); return json(wish.do === 'plan' ? { from: '', to: '', app: '', kind: '', people: [], words: [] } : { best: [0], sure: true });
  }
  if (url.pathname === '/auth/v1/token') seen.token = true;
  json({ access_token: 'a', refresh_token: 'r', user: { user_metadata: { full_name: 'Sam Example' } } });
}); }).listen(8123, '0.0.0.0');

/** Looks inside the page, which only the test build allows. */
async function inside(code) {
  adb('forward', 'tcp:9333', `localabstract:webview_devtools_remote_${sh(`pidof ${APP}`)}`);
  const page = (await (await fetch('http://127.0.0.1:9333/json')).json()).find(p => p.url.includes('index.html')); if (!page) throw new Error('no page');
  const socket = new WebSocket(page.webSocketDebuggerUrl);
  try {
    await new Promise((r, no) => { setTimeout(no, 5000, new Error('the page doesn’t answer')); socket.onopen = r; socket.onerror = () => no(new Error('the page is gone')); });
    const { result } = await new Promise((r, no) => { setTimeout(no, 5000, new Error('no answer')); socket.onmessage = m => r(JSON.parse(m.data)); socket.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: `(async()=>{${code}\n})()`, awaitPromise: true, returnByValue: true } })); });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description); return result.result.value;
  } finally { socket.close(); }
}
const [W] = sh('wm size').match(/(\d+)x(\d+)\s*$/).slice(1).map(Number);
let scale = 0; const px = async ([x, y]) => { scale ||= W / await inside('return innerWidth'); return `${Math.round(x * scale)} ${Math.round(y * scale)}`; };
const tap = async at => sh(`input tap ${await px(at)}`), swipe = async (a, b, ms) => sh(`input swipe ${await px(a)} ${await px(b)} ${ms}`), back = () => sh('input keyevent 4');
/** The middle of something, once it stands still. */
const spot = async find => { let was; return until(find, async () => { const now = await inside(`const e = ${find}; if (!e?.getClientRects().length) return null; const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2].map(Math.round)`), same = now && String(now) === String(was); was = now; return same && now; }); };
const word = text => spot(`[...document.querySelectorAll('.pill, .flat, .places button')].find(b => b.textContent.trim() === ${JSON.stringify(text)} && b.getClientRects().length)`), pill = async text => tap(await word(text));
const S = what => inside(`const S = app.S; return ${what}`), mode = m => until(m, async () => await S('S.mode') === m), best = () => S('S.found[S.cur]?.seen?.about'), front = () => sh('dumpsys activity activities | grep topResumedActivity'), keyboard = () => /mInputShown=true/.test(sh('dumpsys input_method | grep mInputShown'));
const type = text => sh(`input text '${text.replaceAll(' ', '%s')}'`), open = () => sh(`am start -n ${APP}/.MainActivity`);
/** A button of Android itself. */
const system = async (...names) => { const at = await until(names[0], () => { sh('uiautomator dump /sdcard/ui.xml'); const xml = sh('cat /sdcard/ui.xml'); for (const name of names) { const m = xml.match(new RegExp(`text="${name}"[^>]*bounds="\\[(\\d+),(\\d+)\\]\\[(\\d+),(\\d+)\\]"`, 'i')); if (m) return [(+m[1] + +m[3]) / 2, (+m[2] + +m[4]) / 2]; } return null; }, 30_000); sh(`input tap ${at.map(Math.round).join(' ')}`); };

try {
  sh('settings put secure show_ime_with_hard_keyboard 1'); open();
  await step('it asks who you are, and the browser says it', async () => {
    await until('the door', () => word('Google'), 60_000); await wait(1500); picture('door'); await pill('GitHub'); await until('the browser opens', () => seen.authorize, 60_000);
    // Chrome painting takes the whole emulator down, so it only gets to ask. The test walks the rest of the way itself.
    sh('am force-stop com.android.chrome');
    if (!seen.token) { console.log('       (the test takes over from the browser)'); adb('forward', 'tcp:53682', 'tcp:53682'); is((await (await fetch('http://127.0.0.1:8123' + seen.authorize)).text()).includes('snapsack://back'), true); }
    await until('signed in', () => seen.token); await wait(2000); if (!front().includes('snapsack')) open(); await mode('may'); await wait(1200); picture('may'); is(await S('S.shots.length'), 0);
  });
  await step('no is no, and it can ask again', async () => { await pill('Fill the sack'); await wait(1500); picture('android-asks'); await system('Don’t allow', "Don't allow"); await until('it says so', () => S(`S.allowed === 'no'`)); await wait(700); picture('no'); is(await S('S.shots.length'), 0); });
  await step('yes, and they fall in', async () => { await tap(await spot(`document.querySelector('#say .pill')`)); await system('Allow all', 'Allow'); await wait(900); picture('falling'); await mode('home'); is(await S('S.shots.length'), 4); });
  await step('it looks at all of them once', async () => { await until('all', () => S('S.shots.every(s => s.seen)'), 40_000); is(seen.looked.length, 4); is(await S('S.shots.map(s => s.seen.about)'), order.slice(0, 4).map(o => about[o].about)); await wait(900); picture('home'); });
  await step('its pictures are there', async () => is(await inside(`const { shots } = app.S, sizes = []; for (const s of shots) for (const k of ['small', 'full']) { const i = new Image(); i.src = 'https://snapsack.invalid/' + k + '/' + s.id; await i.decode(); sizes.push(i.naturalWidth > 100 && Math.abs(i.naturalWidth / i.naturalHeight - s.wide / s.high) < .02); } return sizes.every(Boolean) && sizes.length`), 8));
  await step('find it with the keyboard open', async () => { await tap(await spot(`document.querySelector('#ask textarea')`)); await until('the keyboard', keyboard); type('dinner with ana'); await until('typed', () => S(`document.querySelector('#ask textarea').value === 'dinner with ana'`)); await wait(700); picture('typing'); sh('input keyevent 66'); await mode('found'); is(await best(), about.ana.about); await until('no keyboard', () => !keyboard()); await wait(900); picture('found'); });
  await step('bigger, and back', async () => { await tap(await inside('return [innerWidth / 2, innerHeight * .38]')); await until('big', () => inside(`return !document.querySelector('#view').hidden`)); await wait(900); picture('big'); back(); await until('small again', () => inside(`return document.querySelector('#view').hidden`)); is(await S('S.mode'), 'found'); });
  await step('share it', async () => { await wait(500); await pill('Share'); try { await until('Android’s sheet', () => /[Cc]hooser|[Rr]esolver/.test(front())); } catch (e) { console.log(sh('logcat -d -t 4000 | grep -E "START u0|dotmoon|hooser" | tail -25')); throw e; } await wait(1200); picture('share'); back(); await until('back', () => front().includes('snapsack')); });
  // Android shows what was copied in a corner for a while, on top of the buttons. So this comes after sharing.
  await step('the words, copied', async () => { await pill('Copy the words'); await until('it says so', () => inside(`return document.querySelector('#toast').classList.contains('on')`)); await wait(7000); });
  await step('back to the start, then look inside', async () => { await wait(500); back(); await mode('home'); await wait(700); await tap(await spot(`document.querySelector('#say .pill')`)); await mode('inside'); await wait(1300); picture('inside'); is(await inside(`return document.querySelectorAll('#wall img').length`), 4); back(); await mode('home'); });
  await step('a new one falls in', async () => { put('wifi', 0); scan(); await until('five', () => S('S.shots.length === 5')); await until('looked at', () => S('S.shots.every(s => s.seen)')); is(await S('S.shots[0].seen.about'), about.wifi.about); });
  await step('pull the bow, another color, another folder', async () => { await wait(900); await tap(await spot(`document.querySelector('#bow')`)); await mode('tags'); await wait(1800); picture('tags'); await tap(await spot(`document.querySelector('[aria-label=night]')`)); await wait(700); picture('night'); await tap(await word('Camera')); await until('six', () => S('S.shots.length === 6')); await tap(await word('Camera')); await until('five again', () => S('S.shots.length === 5')); back(); await mode('home'); });
  await step('it knows them after a restart, also without a server', async () => { broken = 'busy'; sh(`am force-stop ${APP}`); open(); await until('home', () => S(`S.mode === 'home' && S.shots.length === 5 && S.shots.filter(s => s.seen).length >= 5`), 30_000); is(await S('S.settings.color'), 'night'); await tap(await spot(`document.querySelector('#ask textarea')`)); await until('the keyboard', keyboard); type('red shoes'); sh('input keyevent 66'); await mode('found'); await until('the right one', async () => await best() === about.shoes.about); broken = ''; });
  await step('nothing crashed', async () => { const log = sh('logcat -d -b crash'); if (/snapsack/.test(log)) throw new Error(log.slice(0, 1500)); });
} catch (e) { check('all of it', false, e.stack); try { picture('stopped'); } catch {} }
console.log(bad ? `${bad} went wrong` : 'All good'); process.exit(bad ? 1 : 0);
