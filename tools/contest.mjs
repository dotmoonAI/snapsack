// Lets free models compete for the job of looking at screenshots. Every one gets the same pictures and the same question as in
// the real app. Then the app's own search has to find each picture again, only from what that model wrote about it.
//   CLOUDFLARE_ACCOUNT, CLOUDFLARE_KEY, GROQ_KEY, OPENROUTER_KEY    Who has no key doesn't take part.
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import answers from '../tests/contest/answers.mjs';
import { rank } from '../ui/seek.js';
const env = process.env, wait = ms => new Promise(r => setTimeout(r, ms)), at = f => new URL('../' + f, import.meta.url);
// The question comes out of the server itself, so that it is always the same one.
const server = readFileSync(at('server/snapsack.ts'), 'utf8'), KINDS = JSON.parse(server.match(/const KINDS = (\[.*?\]);/s)[1].replaceAll("'", '"')), LOOK = server.match(/const LOOK = `(.*?)`;/s)[1].replace("${KINDS.join(', ')}", KINDS.join(', '));

// What comes back is cleaned up the way the server does it, so nobody loses for writing a list as one line.
const cut = (what, most) => typeof what === 'string' ? what.replace(/\u0000/g, '').trim().slice(0, most) : '', list = (what, many, most) => { const all = Array.isArray(what) ? what : typeof what === 'string' ? what.split(/[,;\n]/) : []; return [...new Set(all.map(w => cut(w, most)).filter(Boolean))].slice(0, many); };
const clean = got => { if (!got) return null; const about = cut(got.about, 400), text = cut(got.text, 2000); return about || text ? { about, text, app: cut(got.app, 40), kind: KINDS.includes(String(got.kind)) ? got.kind : 'other', people: list(got.people, 12, 60), words: list(got.words, 20, 40) } : null; };

// `cost` is Cloudflare's: neurons for a million words in and out. There are 10,000 free ones a day. `day` is what others allow in a day.
const HOSTS = [
  { name: 'Cloudflare', url: env.CONTEST_URL ?? `https://api.cloudflare.com/client/v4/accounts/${env.CLOUDFLARE_ACCOUNT}/ai/v1`, key: env.CLOUDFLARE_ACCOUNT && env.CLOUDFLARE_KEY, calm: { chat_template_kwargs: { enable_thinking: false } }, models: [
    { id: '@cf/meta/llama-4-scout-17b-16e-instruct', cost: [24545, 77273] }, { id: '@cf/mistralai/mistral-small-3.1-24b-instruct', cost: [31876, 50488] }, { id: '@cf/google/gemma-4-26b-a4b-it', cost: [9091, 27273] }, { id: '@cf/qwen/qwen3.8-27b', cost: [40909, 290909] }] },
  { name: 'Groq', url: env.CONTEST_URL ?? 'https://api.groq.com/openai/v1', key: env.GROQ_KEY, calm: { reasoning_effort: 'none' }, models: [{ id: 'qwen/qwen3.8-27b', day: 100 }] },
  { name: 'OpenRouter', url: env.CONTEST_URL ?? 'https://openrouter.ai/api/v1', key: env.OPENROUTER_KEY, calm: { reasoning: { enabled: false } }, models: [{ id: 'particle-ai/particle-1:free', day: 50 }, { id: 'google/gemma-4-31b-it:free', day: 50 }] },
];
const object = text => { const from = text.indexOf('{'); if (from < 0) return null; for (let to = text.lastIndexOf('}'); to > from; to = text.lastIndexOf('}', to - 1)) try { const o = JSON.parse(text.slice(from, to + 1)); return o && typeof o === 'object' && !Array.isArray(o) ? o : null; } catch {} return null; };

/* Nobody gets forever: a site has twelve minutes, shared fairly by its models, and an answer that takes over half a minute is too slow for the app anyway. */
const LIMIT = (env.CONTEST_MINUTES ?? 12) * 60_000, ONLY = (env.CONTEST_ONLY ?? '').toLowerCase();
/** One picture, the way the server asks. */
async function look(host, model, file, more, end) {
  const picture = 'data:image/jpeg;base64,' + readFileSync(at(`tests/contest/${file}.jpg`)).toString('base64'); let why = '';
  for (let turn = 0, strict = true; turn < 6; turn++) {
    if (Date.now() > end) return { got: null, ms: 0, neurons: 0, why: why || 'ran out of time' };
    const from = Date.now(); let r;
    try { r = await fetch(host.url + '/chat/completions', { method: 'POST', signal: AbortSignal.timeout(30_000), headers: { authorization: `Bearer ${host.key}`, 'content-type': 'application/json' }, body: JSON.stringify({ model: model.id, temperature: 0, max_tokens: 900, ...(strict ? { response_format: { type: 'json_object' } } : {}), ...more, messages: [{ role: 'system', content: LOOK }, { role: 'user', content: [{ type: 'text', text: 'The screenshot:' }, { type: 'image_url', image_url: { url: picture } }] }] }) }); } catch (e) { why = e.name === 'TimeoutError' ? 'took over 30 seconds' : 'no answer'; continue; }
    if (r.status === 429 || r.status >= 500) { why = `busy (${r.status})`; await r.body?.cancel(); const pause = Math.min(65, +r.headers.get('retry-after') || 5 * 2 ** turn); await wait(pause * (env.CONTEST_URL ? 1 : 1000)); continue; }
    if (!r.ok) { why = `${r.status} ${(await r.text()).replace(/\s+/g, ' ').slice(0, 140)}`; if (strict) { strict = false; continue; } break; }
    const said = await r.json().catch(() => null), text = said?.choices?.[0]?.message?.content, got = typeof text === 'string' ? object(text) : text && typeof text === 'object' ? text : null, use = said?.usage ?? {};
    const neurons = model.cost ? ((use.prompt_tokens ?? 0) * model.cost[0] + (use.completion_tokens ?? 0) * model.cost[1]) / 1e6 : 0;
    return { got: clean(got), said: String(text ?? '').slice(0, 3000), ms: Date.now() - from, neurons, why: clean(got) ? '' : got ? 'said nothing about the picture' : said?.choices?.[0]?.finish_reason === 'length' ? 'thought for too long' : 'no JSON' };
  }
  return { got: null, ms: 0, neurons: 0, why };
}
const plain = s => String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase(), middle = l => l.length ? [...l].sort((a, b) => a - b)[l.length >> 1] : 0;
const answersKept = [];
async function run(host, model, more, end) {
  const rows = []; for (const a of answers) { rows.push({ a, ...await look(host, model, a.file, more, end) }); if (rows.length === 3 && !rows.some(r => r.got)) break; }
  const good = rows.filter(r => r.got), shots = good.map((r, i) => ({ id: r.a.file, name: '', time: 1.7e12 - i * 864e5, seen: r.got }));
  let read = 0, must = 0, kinds = 0; for (const { a, got } of rows) { must += a.must.length; if (!got) continue; const all = plain([got.about, got.text, got.app, got.people, got.words].flat().join(' \n ')); read += a.must.filter(m => new RegExp(m).test(all)).length; kinds += a.kind.includes(got.kind); }
  const asks = answers.flatMap(a => a.ask.map(ask => [a.file, ask])), found = asks.filter(([file, ask]) => { return rank(shots, ask, null, new Date(1.7e12))[0]?.shot.id === file; }).length;
  answersKept.push({ host: host.name, model: model.id, calm: more !== undefined, rows: rows.map(({ a, said, why, ms, neurons }) => ({ file: a.file, said, why, ms, neurons })) }); if (env.CONTEST_KEEP) writeFileSync(env.CONTEST_KEEP, JSON.stringify(answersKept));
  const neurons = good.length ? good.reduce((n, r) => n + r.neurons, 0) / good.length : 0;
  return { host: host.name, model: model.id, calm: more !== undefined, found: found / asks.length, read: read / must, kinds: kinds / answers.length, answered: good.length / answers.length, ms: middle(good.map(r => r.ms)), day: neurons ? Math.floor(10000 / neurons) : model.day, why: rows.find(r => r.why)?.why ?? '' };
}
const all = (await Promise.all(HOSTS.filter(h => h.key && h.name.toLowerCase().includes(ONLY)).map(async host => { const out = []; for (const model of host.models) { const end = Date.now() + LIMIT / host.models.length; let one = await run(host, model, undefined, end); console.log(`${host.name} ${model.id}: finds ${Math.round(one.found * 100)}% ${one.why}`); if (one.answered < .7 && Date.now() < end) { const calm = await run(host, model, host.calm, end); if (calm.found > one.found) one = calm; } out.push(one); } return out; }))).flat();
if (!all.length) { console.error('Nobody can take part yet. Add at least one key.'); process.exit(1); }
// Finding is what the app is for. Reading comes next, then the time you wait.
for (const o of all) o.points = Math.round(100 * (o.found * .6 + o.read * .25 + o.kinds * .05 + (o.ms ? Math.max(0, 1 - o.ms / 15000) : 0) * .1)); all.sort((a, b) => b.points - a.points);
const part = n => Math.round(n * 100) + '%', best = all[0], text = [`# ${best.points > 50 ? `${best.model} wins` : 'Nobody was good enough'}`, '', '| | Points | Finds it | Reads it | Time | Free a day | Where | |', '|---|---|---|---|---|---|---|---|', ...all.map((o, i) => `| ${i + 1}. ${o.model} | **${o.points}** | ${part(o.found)} | ${part(o.read)} | ${o.ms ? (o.ms / 1000).toFixed(1) + ' s' : '–'} | ${o.day ? '~' + o.day : '–'} | ${o.host} | ${[o.answered < 1 ? `answered ${part(o.answered)}${o.why ? ': ' + o.why.replaceAll('|', '/') : ''}` : '', o.calm ? 'only without thinking' : ''].filter(Boolean).join(', ')} |`), '', `Put this in Supabase as \`SNAPSACK_EYES\`: \`${best.model}\`${best.calm ? '. The server has to turn its thinking off first.' : ''}`, ''].join('\n');
console.log('\n' + text); if (env.GITHUB_STEP_SUMMARY) appendFileSync(env.GITHUB_STEP_SUMMARY, text);
