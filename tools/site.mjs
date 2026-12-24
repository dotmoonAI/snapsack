// Gives the site what it borrows from the app: the sack, the springs, the letters, and the way it finds things.
import { cpSync, mkdirSync, rmSync } from 'node:fs';
const at = new URL('../', import.meta.url), to = new URL('site/app/', at); rmSync(to, { recursive: true, force: true }); mkdirSync(to, { recursive: true });
for (const f of ['hanken-latin.woff2', 'hanken-latin-ext.woff2', 'spring.js', 'sack.js', 'seek.js']) cpSync(new URL('ui/' + f, at), new URL(f, to));
