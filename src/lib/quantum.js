// A small, exact state-vector simulator for the lessons.
//
// Convention: qubit 0 is the top wire in every circuit and the LEFTMOST digit of a ket.
// For n qubits the basis state |q0 q1 ... q(n-1)> has index sum(q_k << (n-1-k)).
// So in 2 qubits, |01> means q0 = 0 and q1 = 1, and it is index 1.
//
// States are stored as two Float64Arrays (real and imaginary parts), so the lessons
// stay fast with up to ~12 qubits. Every gate returns the same State for chaining.

export class State {
  constructor(n, basis = 0) {
    this.n = n;
    this.size = 1 << n;
    this.re = new Float64Array(this.size);
    this.im = new Float64Array(this.size);
    this.re[basis] = 1;
  }

  static fromAmplitudes(n, amps) {
    const s = new State(n);
    s.re.fill(0);
    amps.forEach((a, i) => {
      const [r, m] = Array.isArray(a) ? a : [a, 0];
      s.re[i] = r;
      s.im[i] = m;
    });
    return s;
  }

  clone() {
    const s = new State(this.n);
    s.re.set(this.re);
    s.im.set(this.im);
    return s;
  }

  bit(q) { return 1 << (this.n - 1 - q); }

  // Apply a 2x2 matrix [[a, b], [c, d]] (each entry [re, im]) to qubit q,
  // optionally only where every control qubit is 1.
  apply1(q, m, controls = []) {
    const t = this.bit(q);
    let cmask = 0;
    for (const c of controls) cmask |= this.bit(c);
    const [[a, b], [c, d]] = m;
    const { re, im } = this;
    for (let i = 0; i < this.size; i++) {
      if (i & t) continue;
      if ((i & cmask) !== cmask) continue;
      const j = i | t;
      const r0 = re[i], i0 = im[i], r1 = re[j], i1 = im[j];
      re[i] = a[0] * r0 - a[1] * i0 + b[0] * r1 - b[1] * i1;
      im[i] = a[0] * i0 + a[1] * r0 + b[0] * i1 + b[1] * r1;
      re[j] = c[0] * r0 - c[1] * i0 + d[0] * r1 - d[1] * i1;
      im[j] = c[0] * i0 + c[1] * r0 + d[0] * i1 + d[1] * r1;
    }
    return this;
  }

  h(q) { return this.apply1(q, GATES.H); }
  x(q) { return this.apply1(q, GATES.X); }
  y(q) { return this.apply1(q, GATES.Y); }
  z(q) { return this.apply1(q, GATES.Z); }
  s(q) { return this.apply1(q, GATES.S); }
  sdg(q) { return this.apply1(q, GATES.Sdg); }
  t(q) { return this.apply1(q, GATES.T); }
  tdg(q) { return this.apply1(q, GATES.Tdg); }
  rx(q, th) { return this.apply1(q, rx(th)); }
  ry(q, th) { return this.apply1(q, ry(th)); }
  rz(q, th) { return this.apply1(q, rz(th)); }
  phase(q, th) { return this.apply1(q, phase(th)); }
  cx(c, t) { return this.apply1(t, GATES.X, [c]); }
  cz(c, t) { return this.apply1(t, GATES.Z, [c]); }
  cphase(c, t, th) { return this.apply1(t, phase(th), [c]); }
  ccx(c1, c2, t) { return this.apply1(t, GATES.X, [c1, c2]); }

  swap(a, b) {
    const ba = this.bit(a), bb = this.bit(b);
    const { re, im } = this;
    for (let i = 0; i < this.size; i++) {
      if ((i & ba) && !(i & bb)) {
        const j = (i & ~ba) | bb;
        [re[i], re[j]] = [re[j], re[i]];
        [im[i], im[j]] = [im[j], im[i]];
      }
    }
    return this;
  }

  // Flip the sign of the listed basis states (a phase oracle, as in Grover's search).
  flipSigns(indices) {
    for (const i of indices) { this.re[i] = -this.re[i]; this.im[i] = -this.im[i]; }
    return this;
  }

  // Grover's diffusion step: reflect every amplitude about the mean amplitude.
  invertAboutMean() {
    let mr = 0, mi = 0;
    for (let i = 0; i < this.size; i++) { mr += this.re[i]; mi += this.im[i]; }
    mr /= this.size; mi /= this.size;
    for (let i = 0; i < this.size; i++) {
      this.re[i] = 2 * mr - this.re[i];
      this.im[i] = 2 * mi - this.im[i];
    }
    return this;
  }

  // Quantum Fourier transform on qubits qs (qs[0] is the most significant), with the final swaps.
  qft(qs, inverse = false) {
    const k = qs.length;
    if (!inverse) {
      for (let i = 0; i < k; i++) {
        this.h(qs[i]);
        for (let j = i + 1; j < k; j++) this.cphase(qs[j], qs[i], Math.PI / (1 << (j - i)));
      }
      for (let i = 0; i < Math.floor(k / 2); i++) this.swap(qs[i], qs[k - 1 - i]);
    } else {
      for (let i = 0; i < Math.floor(k / 2); i++) this.swap(qs[i], qs[k - 1 - i]);
      for (let i = k - 1; i >= 0; i--) {
        for (let j = k - 1; j > i; j--) this.cphase(qs[j], qs[i], -Math.PI / (1 << (j - i)));
        this.h(qs[i]);
      }
    }
    return this;
  }

  probabilities() {
    const p = new Float64Array(this.size);
    for (let i = 0; i < this.size; i++) p[i] = this.re[i] ** 2 + this.im[i] ** 2;
    return p;
  }

  // Probability that qubit q reads 1.
  probOne(q) {
    const t = this.bit(q);
    let p = 0;
    for (let i = 0; i < this.size; i++) if (i & t) p += this.re[i] ** 2 + this.im[i] ** 2;
    return p;
  }

  // Measure qubit q: collapses the state and returns 0 or 1. rand() returns a number in [0, 1).
  measure(q, rand = Math.random) {
    const p1 = this.probOne(q);
    const outcome = rand() < p1 ? 1 : 0;
    this.collapse(q, outcome);
    return outcome;
  }

  // Force qubit q to the given outcome (used to show "what if Alice measured 10?").
  collapse(q, outcome) {
    const t = this.bit(q);
    let norm = 0;
    for (let i = 0; i < this.size; i++) {
      const one = (i & t) ? 1 : 0;
      if (one !== outcome) { this.re[i] = 0; this.im[i] = 0; }
      else norm += this.re[i] ** 2 + this.im[i] ** 2;
    }
    if (norm < 1e-15) throw new Error(`Outcome ${outcome} on qubit ${q} has zero probability`);
    const k = 1 / Math.sqrt(norm);
    for (let i = 0; i < this.size; i++) { this.re[i] *= k; this.im[i] *= k; }
    return this;
  }

  // Sample `shots` full measurements without changing the state. Returns counts per basis index.
  sample(shots, rand = Math.random) {
    const p = this.probabilities();
    const cdf = new Float64Array(this.size);
    let acc = 0;
    for (let i = 0; i < this.size; i++) { acc += p[i]; cdf[i] = acc; }
    const counts = new Array(this.size).fill(0);
    for (let s = 0; s < shots; s++) {
      const r = rand() * acc;
      let lo = 0, hi = this.size - 1;
      while (lo < hi) { const mid = (lo + hi) >> 1; if (cdf[mid] < r) lo = mid + 1; else hi = mid; }
      counts[lo]++;
    }
    return counts;
  }

  // Bloch vector [x, y, z] of qubit q (from its reduced density matrix).
  // Length 1 for a pure, unentangled qubit; shorter when it is entangled with others.
  bloch(q) {
    const t = this.bit(q);
    let rho00 = 0, rho11 = 0, r01re = 0, r01im = 0;
    for (let i = 0; i < this.size; i++) {
      if (i & t) continue;
      const j = i | t;
      const ar = this.re[i], ai = this.im[i], br = this.re[j], bi = this.im[j];
      rho00 += ar * ar + ai * ai;
      rho11 += br * br + bi * bi;
      // rho01 = a * conj(b)
      r01re += ar * br + ai * bi;
      r01im += ai * br - ar * bi;
    }
    return [2 * r01re, -2 * r01im, rho00 - rho11];
  }

  // Expectation value of a Pauli string such as "ZI", "XX" (one letter per qubit, qubit 0 first).
  expectPauli(str) {
    const s = this.clone();
    for (let q = 0; q < str.length; q++) {
      const g = str[q].toUpperCase();
      if (g === 'X') s.x(q); else if (g === 'Y') s.y(q); else if (g === 'Z') s.z(q);
    }
    let re = 0;
    for (let i = 0; i < this.size; i++) re += this.re[i] * s.re[i] + this.im[i] * s.im[i];
    return re;
  }

  amplitude(i) { return [this.re[i], this.im[i]]; }

  label(i) { return i.toString(2).padStart(this.n, '0'); }
}

const R = Math.SQRT1_2;
export const GATES = {
  I: [[[1, 0], [0, 0]], [[0, 0], [1, 0]]],
  H: [[[R, 0], [R, 0]], [[R, 0], [-R, 0]]],
  X: [[[0, 0], [1, 0]], [[1, 0], [0, 0]]],
  Y: [[[0, 0], [0, -1]], [[0, 1], [0, 0]]],
  Z: [[[1, 0], [0, 0]], [[0, 0], [-1, 0]]],
  S: [[[1, 0], [0, 0]], [[0, 0], [0, 1]]],
  Sdg: [[[1, 0], [0, 0]], [[0, 0], [0, -1]]],
  T: [[[1, 0], [0, 0]], [[0, 0], [R, R]]],
  Tdg: [[[1, 0], [0, 0]], [[0, 0], [R, -R]]],
};

export function rx(th) {
  const c = Math.cos(th / 2), s = Math.sin(th / 2);
  return [[[c, 0], [0, -s]], [[0, -s], [c, 0]]];
}
export function ry(th) {
  const c = Math.cos(th / 2), s = Math.sin(th / 2);
  return [[[c, 0], [-s, 0]], [[s, 0], [c, 0]]];
}
export function rz(th) {
  const c = Math.cos(th / 2), s = Math.sin(th / 2);
  return [[[c, -s], [0, 0]], [[0, 0], [c, s]]];
}
export function phase(th) {
  return [[[1, 0], [0, 0]], [[0, 0], [Math.cos(th), Math.sin(th)]]];
}

// A single-qubit state from Bloch angles: cos(theta/2)|0> + e^{i phi} sin(theta/2)|1>.
export function fromBloch(theta, phi) {
  return State.fromAmplitudes(1, [
    [Math.cos(theta / 2), 0],
    [Math.sin(theta / 2) * Math.cos(phi), Math.sin(theta / 2) * Math.sin(phi)],
  ]);
}

// Bloch angles back from a vector.
export function anglesOf([x, y, z]) {
  const theta = Math.acos(Math.max(-1, Math.min(1, z)));
  let phi = Math.atan2(y, x);
  if (phi < 0) phi += 2 * Math.PI;
  return { theta, phi };
}

// Deterministic random numbers, so "measure" buttons can be replayed in tests.
export function seededRandom(seed = 1) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function gcd(a, b) { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a; }

export function modPow(base, exp, mod) {
  let r = 1, b = base % mod, e = exp;
  while (e > 0) { if (e & 1) r = (r * b) % mod; b = (b * b) % mod; e >>= 1; }
  return r;
}

// Period finding for Shor's algorithm, computed exactly for t counting qubits:
// P(y) = sum over values v of | (1/2^t) * sum_{x : a^x mod N = v} e^{2 pi i x y / 2^t} |^2
export function periodFindingDistribution(a, N, t) {
  const Q = 1 << t;
  const groups = new Map();
  for (let x = 0; x < Q; x++) {
    const v = modPow(a, x, N);
    if (!groups.has(v)) groups.set(v, []);
    groups.get(v).push(x);
  }
  const p = new Float64Array(Q);
  for (let y = 0; y < Q; y++) {
    let total = 0;
    for (const xs of groups.values()) {
      let re = 0, im = 0;
      for (const x of xs) { const ang = (2 * Math.PI * x * y) / Q; re += Math.cos(ang); im += Math.sin(ang); }
      total += (re * re + im * im) / (Q * Q);
    }
    p[y] = total;
  }
  return p;
}

// The classical period of a^x mod N (for checking the quantum answer).
export function classicalPeriod(a, N) {
  let x = 1, v = a % N;
  while (v !== 1) { v = (v * a) % N; x++; if (x > 4 * N) return null; }
  return x;
}

// Continued-fraction expansion of y / Q, returning the convergent denominators up to maxDen.
export function convergents(y, Q, maxDen) {
  const out = [];
  let [hPrev, h] = [0, 1], [kPrev, k] = [1, 0];
  let num = y, den = Q;
  while (den !== 0) {
    const a = Math.floor(num / den);
    [hPrev, h] = [h, a * h + hPrev];
    [kPrev, k] = [k, a * k + kPrev];
    if (k > maxDen) break;
    out.push({ num: h, den: k });
    [num, den] = [den, num - a * den];
  }
  return out;
}

// Format a complex amplitude for display.
export function fmtAmp(re, im, digits = 3) {
  const z = (v) => (Math.abs(v) < 5e-4 ? 0 : v);
  re = z(re); im = z(im);
  if (im === 0) return re.toFixed(digits);
  if (re === 0) return `${im.toFixed(digits)}i`;
  return `${re.toFixed(digits)} ${im < 0 ? '−' : '+'} ${Math.abs(im).toFixed(digits)}i`;
}

// Quantum phase estimation with t counting qubits for U = phase(2 pi phi) acting on its eigenstate |1>.
// Counting qubit j (qubit 0 is the most significant digit) controls U^(2^(t-1-j)); then the inverse QFT.
// Returns the probability of reading each t-bit number y (an estimate of phi = y / 2^t).
export function qpeDistribution(phi, t) {
  const s = new State(t + 1);
  s.x(t);
  for (let j = 0; j < t; j++) s.h(j);
  for (let j = 0; j < t; j++) s.cphase(j, t, 2 * Math.PI * phi * (1 << (t - 1 - j)));
  s.qft([...Array(t).keys()], true);
  const p = s.probabilities();
  const out = new Float64Array(1 << t);
  for (let i = 0; i < p.length; i++) out[i >> 1] += p[i];
  return out;
}
