// Finds a screenshot by what somebody remembers. This part works without the internet: days, names, words, and also words with a typo.
export const plain = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const split = s => plain(s).match(/[\p{L}\p{N}]+/gu) ?? [];
const SKIP = new Set(('a an the that this those these one i me my you your we it its is was were be been did do have had of on in at to for from with about and or where when what which who some any there screenshot screenshots picture pic photo image saw see sent took made shot find show ' +
  'o os as um uma uns umas que aquele aquela aquilo esse essa isso este esta eu meu minha voce de da do das dos em no na nos nas para pra por com e ou onde quando qual quem foi era estava tava tinha print prints captura foto imagem vi mandei enviei tirei fiz acha mostra ' +
  'el la los las un unos unas ese esa eso aquel yo mi tu del en por con y donde cuando cual quien fue estaba habia captura mande envie hice').split(' '));
/** How many keys are wrong between two words, but never more than it matters. */
export function off(a, b, most = 2) {
  if (Math.abs(a.length - b.length) > most) return most + 1; let two = [], one = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { const now = [i]; let low = i; for (let j = 1; j <= b.length; j++) { let v = Math.min(one[j] + 1, now[j - 1] + 1, one[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, two[j - 2] + 1); now[j] = v; low = Math.min(low, v); } if (low > most) return most + 1; two = one; one = now; } return one[b.length];
}
/** When it was taken. The name of the file knows it best, because files get copied. */
export function taken(name, time) {
  const m = /(?<!\d)(20\d\d)[-_. ]?([01]\d)[-_. ]?([0-3]\d)(?:[-_. T]*(?:at|às|as)?[-_. ]*([0-2]\d)[-_.:h]?([0-5]\d)(?:[-_.:]?([0-5]\d))?)?/i.exec(name ?? ''); if (!m) return time;
  const [y, mo, d, h, mi, s] = m.slice(1).map(n => +(n ?? 0)), at = new Date(y, mo - 1, d, h, mi, s); if (at.getMonth() !== mo - 1 || at.getDate() !== d || h > 23 || +at > time + 1728e5) return time; if (m[4] === undefined) { const was = new Date(time); return was.toDateString() === at.toDateString() ? time : +at + 432e5; } return +at;
}
const WEEK = [['sunday', 'domingo'], ['monday', 'segunda', 'lunes'], ['tuesday', 'terca', 'martes'], ['wednesday', 'quarta', 'miercoles'], ['thursday', 'quinta', 'jueves'], ['friday', 'sexta', 'viernes'], ['saturday', 'sabado']];
const MONTHS = [['january', 'janeiro', 'enero'], ['february', 'fevereiro', 'febrero'], ['march', 'marco', 'marzo'], ['april', 'abril'], ['may', 'maio', 'mayo'], ['june', 'junho', 'junio'], ['july', 'julho', 'julio'], ['august', 'agosto'], ['september', 'setembro', 'septiembre'], ['october', 'outubro', 'octubre'], ['november', 'novembro', 'noviembre'], ['december', 'dezembro', 'diciembre']];
/** Which one of them it is, also with a typo. The closest one wins. */
function which(word, table) { let best = -1, far = 3; table.forEach((names, i) => { for (const n of names) { const d = word === n || word === n + 's' ? 0 : n.length > 5 && word.length > 4 ? off(word, n) : 9; if (d < far && d <= (n.length > 6 ? 2 : 1)) { far = d; best = i; } } }); return best; }

/** The days somebody talks about, and the words that are left. */
export function when(text, now = new Date()) {
  const words = split(text), used = new Set(), day = (back, long = 1) => { const a = new Date(now.getFullYear(), now.getMonth(), now.getDate() - back), b = new Date(now.getFullYear(), now.getMonth(), now.getDate() - back + long); return [+a, +b - 1]; }; let span = null; const use = (i, n = 1) => { for (let j = 0; j < n; j++) used.add(i + j); };
  words.forEach((w, i) => {
    if (span || used.has(i)) return; const next = words[i + 1], prev = words[i - 1], past = ['last', 'past'].includes(prev) || ['passada', 'passado', 'pasada', 'pasado'].includes(next), here = ['this', 'esta', 'essa', 'nessa', 'nesta', 'este', 'neste', 'deste'].includes(prev);
    if (['today', 'hoje', 'hoy', 'tonight'].includes(w)) { span = day(0); use(i); } else if (['yesterday', 'ontem', 'ayer'].includes(w) || w.length > 6 && off(w, 'yesterday') < 3) { span = day(1); use(i); } else if (w === 'anteontem' || w === 'anteayer') { span = day(2); use(i); }
    else if (/^\d+$/.test(w) && +w < 1000 && /^(days?|dias?)$/.test(next ?? '') && (['ago', 'atras'].includes(words[i + 2]) || ['ha', 'hace', 'faz'].includes(prev))) { span = day(+w); use(i, 3); if (words[i + 2] !== 'ago' && words[i + 2] !== 'atras') used.delete(i + 2); if (['ha', 'hace', 'faz'].includes(prev)) use(i - 1); }
    else if (['week', 'semana'].includes(w) && (past || here)) { const d = (now.getDay() + 6) % 7; span = here && !past ? day(d, d + 1) : day(d + 7, 7); use(i); if (['last', 'past', 'this', 'esta', 'essa', 'nessa', 'nesta'].includes(prev)) use(i - 1); if (past && next?.startsWith('pasa') || next === 'passada') use(i + 1); }
    else if (['month', 'mes'].includes(w) && (past || here)) { const m = now.getMonth() - (past ? 1 : 0); span = [+new Date(now.getFullYear(), m, 1), +new Date(now.getFullYear(), m + 1, 1) - 1]; use(i); if (['last', 'past', 'this', 'este', 'neste', 'deste'].includes(prev)) use(i - 1); if (next?.startsWith('pas')) use(i + 1); }
    else if (['year', 'ano'].includes(w) && (past || here)) { const y = now.getFullYear() - (past ? 1 : 0); span = [+new Date(y, 0, 1), +new Date(y + 1, 0, 1) - 1]; use(i); if (['last', 'past', 'this', 'este', 'neste'].includes(prev)) use(i - 1); if (next?.startsWith('pas')) use(i + 1); }
    else { const d = which(w, WEEK); if (d >= 0) { span = day((now.getDay() - d + 7) % 7 || 7); use(i); if (past && ['last', 'past'].includes(prev)) use(i - 1); if (['feira', 'passada', 'passado', 'pasado'].includes(next)) use(i + 1); return; }
      const m = w === 'may' && !['in', 'last', 'of'].includes(prev) || w === 'marco' && !['em', 'de'].includes(prev) ? -1 : which(w, MONTHS); if (m >= 0) { const y = /^20\d\d$/.test(next ?? '') ? +next : now.getFullYear() - (m > now.getMonth() ? 1 : 0); span = [+new Date(y, m, 1), +new Date(y, m + 1, 1) - 1]; use(i); if (/^20\d\d$/.test(next ?? '')) use(i + 1); if (['last', 'past'].includes(prev)) use(i - 1); return; }
      if (/^20[0-3]\d$/.test(w) && ['in', 'from', 'em', 'de', 'en'].includes(prev)) { span = [+new Date(+w, 0, 1), +new Date(+w + 1, 0, 1) - 1]; use(i); } }
  });
  return { span, words: [...new Set(words.filter((w, i) => !used.has(i) && !SKIP.has(w) && (w.length > 1 || /\d/.test(w))))] };
}

// Things people ask for by what they are, like “the price”. The words are not on the picture, but it's easy to see them there.
const SHAPES = [
  ['time clock hour hours hora horas horario relogio reloj', /(?<!\d)(?:[01]?\d|2[0-3])[:h][0-5]\d(?!\d)/],
  ['date calendar data calendario fecha', /(?<!\d)(?:\d{1,2}[/.-]\d{1,2}[/.-](?:\d\d){1,2}|20\d\d-\d\d-\d\d)(?!\d)|(?<!\d)\d{1,2}(?:st|nd|rd|th)? (?:de |of )?(?:jan|feb|fev|mar|apr|abr|may|mai|jun|jul|aug|ago|sep|set|oct|out|nov|dec|dez)|(?:january|february|march|april|may|june|july|august|september|october|november|december) \d/i],
  ['price cost preco precio valor', /(?:R\$|[$€£¥])\s?\d|\d\s?(?:€|reais|USD|EUR|BRL)/], ['email mail correo', /[^\s@]+@[^\s@]+\.\w{2,}/], ['link url website site', /https?:\/\/|www\./i], ['phone telephone telefone celular telefono', /\+?\d[\d ()-]{8,}\d/],
].map(([names, looks]) => [new Set(names.split(' ')), looks]);
const TIMEY = /\d|\b(ago|days?|weeks?|months?|years?|weekend|morning|afternoon|evening|night|christmas|easter|summer|winter|spring|autumn|fall|recent(ly)?|earlier|dias?|semanas?|mes(es)?|anos?|atras|manha|tarde|noite|natal|pascoa|verao|inverno|outono|primavera|recente(mente)?|fim de semana|hace|manana|noche|navidad|verano|invierno|otono)\b/;
/** Did they say anything about when? Only then do days count. */
export const timed = (text, now) => !!when(text, now).span || TIMEY.test(plain(text));
const HEFT = { people: 5, app: 4.5, words: 3, about: 3, kind: 2.500, text: 2, name: 1.500 }, kept = new WeakMap();
/** What is known about a screenshot, as words. */
function bag(shot) {
  const has = kept.get(shot); if (has && has.of === shot.seen) return has.bag; const s = shot.seen ?? {}, bag = new Map(), put = (part, text) => { for (const w of split(text)) if (!((bag.get(w) ?? 0) >= HEFT[part])) bag.set(w, HEFT[part]); };
  put('name', shot.name?.replace(/\.\w+$/, '').replace(/\d{4,}/g, ' ')); put('text', s.text); put('kind', s.kind); put('about', s.about); put('words', s.words?.join(' ')); put('app', s.app); put('people', s.people?.join(' ')); kept.set(shot, { of: shot.seen, bag }); return bag;
}
function hit(bag, w) {
  const whole = bag.get(w); if (whole) return whole; let best = 0; if (w.length < 3) return 0;
  for (const [has, heft] of bag) { if (heft * .85 <= best) continue; if (has.startsWith(w)) best = Math.max(best, heft * .8); else if (has.length > 4 && w.startsWith(has)) best = Math.max(best, heft * .6); else if (w.length > 4 && has.length > 4 && heft * .5 > best && off(w, has, w.length > 7 ? 2 : 1) <= (w.length > 7 ? 2 : 1)) best = heft * .5; }
  return best;
}
/** The ones that fit, the best first. `more` is what the server understood. */
export function rank(shots, text, more = null, now = new Date(), any = false) {
  const own = when(text, now), said = !!own.span || TIMEY.test(plain(text)), at = d => { const [y, m, n] = d.split('-').map(Number); return +new Date(y, m - 1, n); }, span = more?.from || more?.to ? [more.from ? at(more.from) : 0, more.to ? at(more.to) + 864e5 - 1 : Infinity] : own.span; if (any) { if (!span || !own.words.length) return []; more = more && { ...more, from: '', to: '' }; }
  const words = new Map(own.words.map(w => [w, 1])), add = (list, k) => { for (const one of list ?? []) for (const w of split(one)) if (!SKIP.has(w) && !words.has(w)) words.set(w, k); }; if (more) { add(more.people, 1); add([more.app], .9); add(more.words, .45); if (more.kind) add([more.kind], .5); }
  let pool = shots; if (span && !any) { const inside = shots.filter(s => s.time >= span[0] && s.time <= span[1]); if (inside.length) pool = inside; else if (!words.size) return []; }
  if (!words.size) return span && said ? [...pool].sort((a, b) => b.time - a.time).map(shot => ({ shot, score: 1 })) : [];
  const rows = pool.map(shot => ({ shot, bag: bag(shot), hits: [] })), list = [...words]; const rare = list.map(([w], i) => { let n = 0; const shape = SHAPES.find(([names]) => names.has(w))?.[1]; for (const r of rows) if ((r.hits[i] = Math.max(hit(r.bag, w), shape?.test(r.shot.seen?.text ?? '') ? 1.6 : 0)) > 0) n++; return Math.log(1 + rows.length / (1 + n)) + .3; });
  const all = list.reduce((n, [, k]) => n + (k === 1 ? 1 : 0), 0); for (const r of rows) { let whole = 0; r.score = list.reduce((sum, [, k], i) => { if (r.hits[i] && k === 1) whole++; return sum + r.hits[i] * k * rare[i]; }, 0) * (1 + (all ? whole / all : 0)); r.all = all > 0 && whole === all; }
  const good = rows.filter(r => r.score > 0).sort((a, b) => b.score - a.score || b.shot.time - a.shot.time), top = good[0]?.score ?? 0; const out = good.filter(r => r.score > top * .12).map(({ shot, score, all }) => ({ shot, score, all })); if (out.length || !span || any) return out; if (!said) return pool === shots ? [] : rank(shots, text, more && { ...more, from: '', to: '' }, now); return [...pool].sort((a, b) => b.time - a.time).map(shot => ({ shot, score: .1 }));
}
