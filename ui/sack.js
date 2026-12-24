// The sack: a big round rim of cloth, a string that runs through it, and a bow. Everything that falls in or jumps out makes it wobble.
export const MARK = 'M151.95 83.5C156.47 86.15 161.58 87.42 166.5 89.33C177.88 93.76 187.95 99.53 197.5 107.26C213.18 119.94 222.54 137.67 225.16 157.5C230.22 195.74 211.1 219.66 173.5 224.74C158.31 226.79 142.78 225.81 127.5 225.81C99.77 225.81 54.17 229.13 37.05 201.5C33.07 195.07 31.17 187.86 29.83 180.5C27.42 167.26 28.63 153.08 33.29 140.5C41.37 118.69 59.36 101.67 80.5 92.27C89.98 88.06 104.15 86.66 110.16 77.5C96.78 63.09 84.71 82.49 75.5 72.92C73.1 70.43 71.88 66.91 72.63 63.5C75.03 52.58 92.33 50.04 101.5 51.14C108.78 52.02 115.06 55.9 121.5 58.17C129.11 44.21 139.95 33.34 154.5 26.71C200.17 5.9 221.23 53.03 189.5 72.67C178.13 79.71 165.03 81.82 151.95 83.5ZM143.18 62.5C150.84 63.31 179.83 59.49 182.83 50.5C183.56 48.33 183.06 46.65 182.83 44.5C170.15 36.2 150.41 52.5 143.18 62.5Z';
export const COLORS = {
  peach: { sky: '#fdd8c0', sack: '#291d13', fold: '#3d2920', string: '#fe885a', ink: '#291d13' },
  sky: { sky: '#cbe4ff', sack: '#10233d', fold: '#1d3657', string: '#ffc53d', ink: '#10233d' },
  mint: { sky: '#c9f2dc', sack: '#0e2a20', fold: '#1a4032', string: '#ff7da6', ink: '#0e2a20' },
  lilac: { sky: '#e3d8ff', sack: '#231539', fold: '#362454', string: '#ffab2e', ink: '#231539' },
  butter: { sky: '#ffe69c', sack: '#2b2106', fold: '#433511', string: '#4c8dff', ink: '#2b2106' },
  night: { sky: '#16171d', sack: '#2d2f3b', fold: '#3d4050', string: '#9fb0ff', ink: '#ffffff' },
};
export const CARDS = ['#8fd3ff', '#9eb1fd', '#ffd166', '#7be3b1', '#ffb0c4'];
const TAU = Math.PI * 2, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, k) => a + (b - a) * k;
// Where the folds are, on a sack 1440 wide with its middle at 720 and its top at 311: from, how it bends, to.
const FOLDS = [[90, 566, 145, 598, 180, 650], [297, 450, 299, 545, 337, 618], [526, 381, 556, 432, 566, 487], [850, 371, 812, 432, 808, 505], [1202, 476, 1195, 575, 1146, 660], [1420, 620, 1368, 648, 1327, 698]];

export class Sack {
  constructor() { this.n = 49; this.y = new Float32Array(this.n); this.v = new Float32Array(this.n); this.t = 0; this.top = 0; this.bow = { a: 0, v: 0, pull: 0 }; this.fell = 0; this.busy = 0; this.color = COLORS.peach; }
  /** How big it is. The top is the highest point of the rim. */
  size(W, H) { this.W = W; this.H = H; this.R = Math.max(W * .792, Math.min(H * .78, 620)); this.k = clamp(W / 1440, .62, 1.25); this.slim = W < 700; }
  still(x) { const d = x - this.W / 2; return this.top + this.R - Math.sqrt(Math.max(0, this.R * this.R - d * d)); }
  wave(x) { const p = clamp(x / this.W) * (this.n - 1), i = Math.min(this.n - 2, Math.floor(p)), k = p - i; return mix(this.y[i], this.y[i + 1], k * k * (3 - 2 * k)); }
  /** Where the rim is right now, and how steep it is there. */
  rim(x) { return this.still(x) + this.wave(x); }
  lean(x) { return Math.asin(clamp((x - this.W / 2) / this.R, -1, 1)); }
  /** Something goes in (down) or out (up) at x. */
  push(x, power, wide = 90) { for (let i = 0; i < this.n; i++) { const d = (i / (this.n - 1) * this.W - x) / wide; this.v[i] += power * Math.exp(-d * d); } this.bow.v += power * .0022 * (x < this.W * .7 ? 1 : -1); }
  /** Somebody is looking for something in there. */
  rummage(on) { this.busy = on ? 1 : 0; }
  step(dt) {
    this.t += dt; const { n, y, v } = this, steps = Math.max(1, Math.ceil(dt / .008)), d = dt / steps; let moving = this.busy;
    if (this.busy) { const x = this.W * (.5 + .3 * Math.sin(this.t * 5.3) * Math.sin(this.t * 2.1)); this.push(x, -dt * 5200 * (.5 + .5 * Math.sin(this.t * 13)), this.W * .07); this.push(this.W - x, dt * 1500, this.W * .1); }
    for (let s = 0; s < steps; s++) {
      for (let i = 0; i < n; i++) { const l = y[Math.max(0, i - 1)], r = y[Math.min(n - 1, i + 1)]; v[i] += ((l + r - 2 * y[i]) * 900 - y[i] * 130 - v[i] * 7.5) * d; }
      for (let i = 0; i < n; i++) y[i] = clamp(y[i] + v[i] * d, -90, 90);
      const b = this.bow; b.v += (-b.a * 60 - b.v * 3.2) * d; b.a = clamp(b.a + b.v * d, -1.2, 1.2);
    }
    for (let i = 0; i < n; i++) if (Math.abs(v[i]) > .6 || Math.abs(y[i]) > .15) { moving = 1; break; }
    return !!moving || Math.abs(this.bow.v) > .01;
  }
  /** A point on the string. It runs a bit under the rim, never quite straight. */
  thread(x) { const a = this.lean(x), deep = (28 + 9 * Math.sin(a * 7.2 + 1.1 + Math.sin(this.t * .5) * .35) + 3.500 * Math.sin(this.t * .9 + a * 5)) * Math.max(.72, this.k); return [x - Math.sin(a) * deep * .6, this.still(x) + deep + this.wave(x) * .82]; }
  knot() { const x = this.W * (this.slim ? .74 : .7257); return this.thread(x); }
  draw(g, { string = true } = {}) {
    const { W, H, k, color: c } = this; if (this.top > H + 40) return; g.fillStyle = c.sack; g.beginPath(); g.moveTo(-20, H + 20); g.lineTo(-20, this.rim(0)); const step = Math.max(8, W / 90); for (let x = 0; x <= W; x += step) g.lineTo(x, this.rim(x)); g.lineTo(W + 20, this.rim(W)); g.lineTo(W + 20, H + 20); g.closePath(); g.fill();
    if (this.top < -this.R * .4 || this.top + this.R * .5 < 0) return;
    // The folds of the cloth.
    g.lineCap = g.lineJoin = 'round'; g.strokeStyle = c.fold; g.lineWidth = 10 * Math.max(.7, k); const sx = W / 1440, sy = this.R / 1140, long = this.slim ? .74 : 1;
    for (const f of FOLDS) { const p = i => { const x = W / 2 + (f[i] - 720) * sx, flat = 311 + 1140 - Math.sqrt(1140 ** 2 - (f[0] - 720) ** 2); return [x, this.still(W / 2 + (f[0] - 720) * sx) + ((f[i + 1] - flat) * Math.max(sy, .8)) * long + this.wave(x) * (i ? .45 : .8)]; }; g.beginPath(); g.moveTo(...p(0)); g.quadraticCurveTo(...p(2), ...p(4)); g.stroke(); }
    if (string) this.string(g);
  }
  string(g) {
    const { W, color: c } = this, k = Math.max(.72, this.k), step = Math.max(10, W / 60); g.strokeStyle = g.fillStyle = c.string; g.lineCap = g.lineJoin = 'round'; g.lineWidth = 13 * k; g.beginPath(); for (let x = -30; x <= W + 30; x += step) g.lineTo(...this.thread(x)); g.stroke();
    const [x, y] = this.knot(), a = this.bow.a, pull = this.bow.pull, s = k * (this.slim ? 1.02 : 1), sway = Math.sin(this.t * 1.1) * .035; g.save(); g.translate(x, y); g.rotate(this.lean(x) * .3); g.scale(s, s); g.lineWidth = 13;
    // One loop and two ends.
    g.save(); g.rotate(a * .5 + sway); g.scale(1 - pull * .7, 1 - pull * .45); g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(58, -24, 134, 0, 128, 50); g.bezierCurveTo(122, 100, 62, 102, 36, 60); g.bezierCurveTo(24, 40, 12, 14, 0, 0); g.stroke(); g.restore();
    g.save(); g.rotate(a * .9 - sway); g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(-18, 24, -34, 54, -62 - pull * 30, 74 + pull * 40); g.stroke(); g.restore(); g.save(); g.rotate(a * 1.1 + sway * 1.4); g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(16, 34, 34, 56, 32, 98 + pull * 70); g.stroke(); g.restore();
    g.beginPath(); g.ellipse(0, 0, 17, 14, 0, 0, TAU); g.fill(); g.restore();
  }
}
/** A name that stands on the rim, letter by letter. The letters go up a little when something passes under them. */
export function name(g, sack, text, { size, color, weight = 700, born = 1, font = 'Hanken' }) {
  g.save(); g.font = `${weight} ${size}px ${font}`; g.textAlign = 'center'; g.fillStyle = color; const chars = [...text], wide = chars.map((c, i) => g.measureText(chars.slice(0, i + 1).join('')).width - (i ? g.measureText(chars.slice(0, i).join('')).width : 0)), track = -size * .012, all = wide.reduce((a, b) => a + b + track, 0); let at = -all / 2;
  chars.forEach((c, i) => { const mid = at + wide[i] / 2, a = mid / (sack.R + size * .12), b = clamp(born * (1 + chars.length * .09) - i * .09), up = b <= 0 ? 1 : b >= 1 ? 0 : 1 - (1 + 2.6 * (b - 1) ** 3 + 1.6 * (b - 1) ** 2); at += wide[i] + track; if (b <= 0) return; const x = sack.W / 2 + Math.sin(a) * sack.R; g.save(); g.translate(sack.W / 2, sack.top + sack.R); g.rotate(a); g.translate(0, -sack.R + sack.wave(x) * .9 - size * .025 + up * size * 1.1); g.fillText(c, 0, 0); g.restore(); }); g.restore(); return all;
}
