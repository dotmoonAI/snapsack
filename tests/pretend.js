// Stands in for the real app in a normal browser. It never ships.
(() => {
  const q = new URLSearchParams(location.search), day = 864e5, on = {}; let kept = q.has('fresh') ? [] : (window.LIST ?? []).map(s => ({ ...s, time: Date.now() - s.back * day, seen: q.has('unseen') ? null : s.seen })), account = q.has('door') ? null : 'dotmoon', settings = { may: !q.has('door') && !q.has('may'), color: q.get('color') ?? 'peach' }, stop;
  const all = (window.LIST ?? []).map(s => ({ ...s, time: Date.now() - s.back * day })), wait = ms => new Promise(r => setTimeout(r, ms)); const many = +q.get('many') || 0; if (many) kept = Array.from({ length: many }, (_, i) => ({ ...all[i % all.length], id: all[i % all.length].id + '-' + i, time: Date.now() - i * day / 6 }));
  if (q.has('phone')) { window.PHONE = { typing() {} }; document.documentElement.classList.add('phone'); document.documentElement.style.setProperty('--top', '28px'); document.documentElement.style.setProperty('--low', '20px'); }
  window.pretend = id => `/shots/${id.split('-')[0]}.jpg`; window.calls = [];
  const does = {
    start: () => ({ portuguese: q.has('pt'), account, settings, version: '0.1.0', folders: [{ name: 'Screenshots', path: 'a', on: true }, { name: 'OneDrive', path: 'b', on: true }, { name: 'ShareX', path: 'c', on: false }], shots: settings.may ? kept : [], allowed: q.get('allowed') ?? 'yes' }),
    shots: () => ({ shots: kept.length ? kept : all, allowed: 'yes' }), allow: () => 'yes', set: ({ name, value }) => { settings[name] = value; }, newest: () => q.get('new'), chain: () => '{"mcpServers":{}}',
    look: async ({ id }) => { await wait(700); if (q.get('look')) throw q.get('look'); return all.find(s => s.id === id.split('-')[0]).seen; },
    ask: async ({ wish }) => { await wait(+q.get('slow') || 350); if (q.has('alone')) throw 'notyet'; if (wish.do === 'plan') return { from: '', to: '', app: '', kind: '', people: [], words: /trainers/.test(wish.ask) ? ['sneakers'] : [] }; return { best: [0], sure: true }; },
    sign_in: async () => { await Promise.race([wait(1200), new Promise((_, no) => { stop = () => no(''); })]); return account = 'dotmoon'; }, sign_in_stop: () => stop?.(), sign_out: () => { account = null; on.account?.({}); },
  };
  window.__TAURI__ = { core: { invoke: async (name, args = {}) => { window.calls.push([name, args]); return does[name]?.(args); } }, event: { listen: async (name, f) => { on[name] = f; } }, window: { getCurrentWindow: () => ({ minimize() {}, toggleMaximize() {}, close() {} }) } }; window.tell = (name, payload) => on[name]?.({ payload });
})();
