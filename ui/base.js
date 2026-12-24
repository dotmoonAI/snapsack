// What every part of the page uses.
import { MARK } from './sack.js';
export const { invoke } = window.__TAURI__.core, { listen } = window.__TAURI__.event, $ = s => document.querySelector(s);
export const phone = !!window.PHONE, touch = matchMedia('(pointer: coarse)').matches || phone, windows = navigator.userAgent.includes('Windows');
/** Everything the app knows right now. `mode` is one of door, may, home, found, inside, tags, clear, fresh. */
export const S = { mode: '', shots: [], settings: {}, account: null, version: '', folders: [], cur: 0, found: [], sure: false, asked: '', turn: 0, slow: '' };
export const pic = (id, size = 'small') => window.pretend ? window.pretend(id, size) : phone ? `https://snapsack.invalid/${size}/${id}` : windows ? `http://shot.localhost/${size}/${id}` : `shot://localhost/${size}/${id}`;
export const buzz = () => { if (phone) invoke('buzz').catch(() => {}); };
/** The clock of a phone is white where it is dark. */
let lit; export const bars = dark => { const light = dark || S.settings.color === 'night'; if (phone && light !== lit) invoke('bars', { light: lit = light }).catch(() => {}); };
const icon = { copy: '<rect x="8" y="8" width="12" height="13" rx="3.500"/><path d="M16 5V4.500A2.500 2.500 0 0 0 13.500 2H6.500A3.500 3.500 0 0 0 3 5.500V13.500A2.500 2.500 0 0 0 5.500 16"/>', text: '<path d="M5 7V5.500H19V7M12 5.500V19M9.500 19H14.500"/>', share: '<path d="M12 15V3.500M7.500 7.500L12 3L16.500 7.500M5 12V18A3 3 0 0 0 8 21H16A3 3 0 0 0 19 18V12"/>', folder: '<path d="M3 7.500A3 3 0 0 1 6 4.500H9L11.500 7H18A3 3 0 0 1 21 10V16.500A3 3 0 0 1 18 19.500H6A3 3 0 0 1 3 16.500Z"/>' };
export const line = n => `<svg class="line" viewBox="0 0 24 24" aria-hidden="true">${icon[n]}</svg>`; export const bag = (color = 'currentColor') => `<svg viewBox="22 14 210 220" aria-hidden="true"><path fill="${color}" fill-rule="evenodd" d="${MARK}"/></svg>`;
export const make = (tag, text, more = {}) => Object.assign(document.createElement(tag), { textContent: text, ...more }), pill = (html, does, kind = '') => { const b = document.createElement('button'); b.className = 'pill ' + kind; b.innerHTML = html; b.onclick = does; return b; };
