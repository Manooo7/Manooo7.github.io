// The homepage world: one persistent Three.js scene, conducted by native scroll.
//
// World bible (short):
//   place      a quiet bench in daylight: a warm paper floor, a clay plinth, a glass Bloch sphere,
//              and behind it six circuit lines on the floor running into six small qubits.
//   materials  clay (rough, warm), glass (faint, clearcoat), ink rings, one vermilion arrow.
//   light      soft sky fill + one warm key from the upper right with soft shadows; paper-coloured fog.
//   motion     the camera travels between six composed views; the arrow's state is a pure function
//              of scroll progress, so the same scroll position always shows the same thing.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createBlochModel, rotateVec, gateRotation, textSprite, COLORS } from './blochModel.js';
import { simulate, addGate } from '../lib/circuit.js';

const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => t * t * (3 - 2 * t);
const v3 = (a) => new THREE.Vector3(...a);

// The scene ledger: one camera endpoint per chapter (desktop, then a pulled-back phone version).
export const CHAPTERS = [
  { id: 'hero',    cam: [5.4, 3.9, 8.2],  target: [0, 2.0, 0],     fov: 32, shift: 0, shiftY: -0.36, phone: { cam: [6.2, 4.6, 10.8], target: [0, 1.6, 0], fov: 44, shiftY: -0.3 } },
  { id: 'arrow',   cam: [1.9, 2.6, 4.1],  target: [0, 2.15, 0],    fov: 32, shift: 0.16, phone: { cam: [2.4, 3.2, 6.4], target: [0, 1.7, 0], fov: 44 } },
  { id: 'phase',   cam: [0.9, 6.0, 2.2],  target: [0, 2.0, 0],     fov: 34, shift: 0.15, phone: { cam: [1.1, 7.6, 3.2], target: [0, 1.4, 0], fov: 46 } },
  { id: 'gates',   cam: [5.4, 3.1, 4.6],  target: [-0.5, 2.1, -0.5], fov: 34, shift: 0.17, phone: { cam: [6.4, 3.8, 6.4], target: [0, 1.6, 0], fov: 46 } },
  { id: 'circuit', cam: [0.4, 7.4, 1.4],  target: [0, 0.55, -8.6], fov: 40, shift: 0.2, phone: { cam: [0.4, 10.2, 4.6], target: [0, 0.4, -8.8], fov: 48 } },
  { id: 'about',   cam: [6.4, 2.5, 7.4],  target: [-1.8, 1.6, -2.2], fov: 34, shift: 0.2, phone: { cam: [7.6, 3.2, 10.6], target: [0.6, 1.5, -0.6], fov: 46 } },
];

// The demo circuit on the floor: each wire turns its own qubit, so every small arrow points somewhere different.
const DEMO = [
  { type: 'H', col: 0, q: 0 },
  { type: 'RY', col: 0, q: 1, angle: 60 },
  { type: 'X', col: 0, q: 2 },
  { type: 'H', col: 0, q: 3 }, { type: 'S', col: 1, q: 3 },
  { type: 'RY', col: 0, q: 4, angle: 120 }, { type: 'RZ', col: 1, q: 4, angle: 45 },
  { type: 'H', col: 1, q: 5 }, { type: 'Z', col: 2, q: 5 },
];

function clayMaterial(color = COLORS.clay) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.92, metalness: 0 });
}

function gateBlock(label, color = COLORS.ink) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new RoundedBoxGeometry(0.62, 0.3, 0.62, 3, 0.07), clayMaterial(0xf6f3ec));
  body.castShadow = true; body.receiveShadow = true;
  g.add(body);
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#' + color.toString(16).padStart(6, '0');
  ctx.font = `500 ${label.length > 2 ? 92 : 132}px "JetBrains Mono", ui-monospace, monospace`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(label, 128, 138);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  const face = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5), new THREE.MeshBasicMaterial({ map: tex, transparent: true }));
  face.rotation.x = -Math.PI / 2;
  face.position.y = 0.151;
  g.add(face);
  return g;
}

export function createWorld(canvas, { reducedMotion = false } = {}) {
  const phone = () => innerWidth < 760;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  const dprCap = phone() ? 1.5 : 2;
  renderer.setPixelRatio(Math.min(dprCap, window.devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.02;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const paper = new THREE.Color(COLORS.paper);
  scene.background = paper;
  scene.fog = new THREE.Fog(paper, 16, 42);

  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 120);

  // light: sky fill, warm key with soft shadows, a cool rim from behind
  scene.add(new THREE.HemisphereLight(0xffffff, 0xcfc6b4, 1.35));
  const key = new THREE.DirectionalLight(0xfff1df, 2.4);
  key.position.set(6, 10, 5);
  key.castShadow = true;
  key.shadow.mapSize.set(phone() ? 1024 : 2048, phone() ? 1024 : 2048);
  key.shadow.camera.left = -9; key.shadow.camera.right = 9; key.shadow.camera.top = 9; key.shadow.camera.bottom = -13;
  key.shadow.camera.near = 1; key.shadow.camera.far = 40;
  key.shadow.bias = -0.0004;
  key.shadow.radius = 5;
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xdfe9ff, 0.6);
  rim.position.set(-6, 5, -8);
  scene.add(rim);

  // floor
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(140, 140), new THREE.MeshStandardMaterial({ color: COLORS.paper, roughness: 1 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  // the plinth: a turned clay column with a lip, built from a profile
  const prof = [[0, 0], [1.18, 0], [1.18, 0.06], [1.08, 0.12], [1.02, 0.78], [1.12, 0.84], [1.12, 0.92], [0, 0.92]].map(([x, y]) => new THREE.Vector2(x, y));
  const plinth = new THREE.Mesh(new THREE.LatheGeometry(prof, 96), clayMaterial());
  plinth.castShadow = true; plinth.receiveShadow = true;
  scene.add(plinth);
  const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 0.3, 16), new THREE.MeshStandardMaterial({ color: COLORS.ink2, roughness: 0.5, metalness: 0.4 }));
  pin.position.y = 1.07;
  scene.add(pin);

  // the main Bloch sphere
  const main = createBlochModel({ radius: 1 });
  main.group.position.set(0, 2.15, 0);
  scene.add(main.group);

  // floating gate blocks for the "gates" chapter
  const floatH = gateBlock('H'); floatH.position.set(1.0, 3.25, -1.6); floatH.rotation.set(0.55, 0.5, 0.15);
  const floatX = gateBlock('X'); floatX.position.set(1.7, 1.35, -1.1); floatX.rotation.set(-0.3, 0.9, 0.2);
  scene.add(floatH, floatX);

  // the circuit on the floor and the six small qubits it runs into
  const circuit = DEMO.reduce((c, g) => addGate(c, g), { qubits: 6, gates: [] });
  const st = simulate(circuit);
  const spacing = 1.45, x0 = -spacing * 2.5, zQ = -6.8, zStart = -14.4;
  const lineMat = new THREE.MeshBasicMaterial({ color: COLORS.ink, transparent: true, opacity: 0.55 });
  const small = [];
  for (let q = 0; q < 6; q++) {
    const x = x0 + q * spacing;
    const line = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.006, zQ - zStart - 0.6), lineMat);
    line.position.set(x, 0.004, (zStart + zQ - 0.6) / 2);
    scene.add(line);
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 0.5, 48), clayMaterial());
    ped.position.set(x, 0.25, zQ);
    ped.castShadow = true; ped.receiveShadow = true;
    scene.add(ped);
    const m = createBlochModel({ radius: 0.4, labels: false, detail: 0.6 });
    m.setGuides(false);
    m.group.position.set(x, 0.95, zQ);
    m.setVector(st.bloch(q));
    scene.add(m.group);
    small.push(m);
    const tag = textSprite(`q${q}`, { size: 0.26 });
    tag.position.set(x, 0.04, zStart - 0.5);
    tag.material.depthTest = true;
    scene.add(tag);
  }
  for (const g of circuit.gates) {
    const label = g.type === 'RY' ? 'Ry' : g.type === 'RZ' ? 'Rz' : g.type;
    const b = gateBlock(label, g.type.startsWith('R') ? COLORS.phase : COLORS.ink);
    b.position.set(x0 + g.q * spacing, 0.15, zStart + 1.6 + g.col * 1.9);
    scene.add(b);
  }

  // ---------- state as a pure function of progress ----------
  const S = Math.PI;
  const hero = [Math.sin(0.9) * Math.cos(0.7), Math.sin(0.9) * Math.sin(0.7), Math.cos(0.9)];
  // Each chapter's move happens while the reader scrolls INTO it, so the finished state is on screen
  // while its words are read: tilt (0 to 1), phase sweep (1 to 2), H then X (2 to 3), then rest.
  const [axH, angH] = gateRotation('H');
  const [axX, angX] = gateRotation('X');
  const afterSweep = [0, -1, 0];
  const afterH = rotateVec(afterSweep, axH, angH);
  const afterX = rotateVec(afterH, axX, angX);
  function arrowAt(p, time) {
    const idle = 0; // Formwork: nothing ambient; the state follows scroll only
    if (p <= 0.5) return blend(rotateVec(hero, [0, 0, 1], idle * (1 - p * 2)), [0, 0, 1], ease(p * 2));
    if (p <= 1) { const th = ease((p - 0.5) * 2) * (S / 3); return [Math.sin(th), 0, Math.cos(th)]; }
    if (p <= 2) {
      const t = p - 1;
      const th = S / 3 + (S / 6) * ease(Math.min(1, t / 0.25));
      const ph = 1.5 * S * ease(t);
      return [Math.sin(th) * Math.cos(ph), Math.sin(th) * Math.sin(ph), Math.cos(th)];
    }
    if (p <= 3) {
      const t = p - 2;
      return t < 0.5 ? rotateVec(afterSweep, axH, angH * ease(t * 2)) : rotateVec(afterH, axX, angX * ease((t - 0.5) * 2));
    }
    return rotateVec(afterX, [0, 0, 1], idle * 0.6 * Math.min(1, p - 3));
  }
  function blend(a, b, t) {
    const m = a.map((x, k) => x * (1 - t) + b[k] * t);
    const l = Math.hypot(...m) || 1;
    return m.map((x) => x / l);
  }

  // ---------- camera ----------
  const pos = new THREE.Vector3(), tgt = new THREE.Vector3();
  let fov = 34, shift = 0.15, shiftY = 0;
  const pointer = { x: 0, y: 0, sx: 0, sy: 0 };
  addEventListener('pointermove', (e) => {
    pointer.x = (e.clientX / innerWidth) * 2 - 1;
    pointer.y = (e.clientY / innerHeight) * 2 - 1;
  }, { passive: true });

  function frameAt(p) {
    const i = Math.min(CHAPTERS.length - 1, Math.floor(p));
    const j = Math.min(CHAPTERS.length - 1, i + 1);
    const t = ease(p - i);
    const ph = phone();
    // phones: the words sit low on most chapters, so the subject rises (shiftY 0.2); the hero's words sit high, so it drops
    const A = ph ? { ...CHAPTERS[i], shiftY: 0.2, ...CHAPTERS[i].phone, shift: 0 } : CHAPTERS[i];
    const B = ph ? { ...CHAPTERS[j], shiftY: 0.2, ...CHAPTERS[j].phone, shift: 0 } : CHAPTERS[j];
    pos.copy(v3(A.cam)).lerp(v3(B.cam), t);
    tgt.copy(v3(A.target)).lerp(v3(B.target), t);
    fov = lerp(A.fov, B.fov, t);
    shift = lerp(A.shift, B.shift, t);
    shiftY = lerp(A.shiftY || 0, B.shiftY || 0, t);
  }

  function resize() {
    const w = innerWidth, h = innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  addEventListener('resize', resize);
  resize();

  let progress = 0;
  let raf = 0, last = 0, time = 0, running = true;
  function render(now = 0) {
    raf = requestAnimationFrame(render);
    if (!running || document.hidden) { last = now; return; }
    const dt = last ? Math.min(1 / 30, (now - last) / 1000) : 1 / 60;
    last = now;
    time += dt;

    frameAt(progress);
    // restrained pointer parallax, off for reduced motion and touch
    if (false) { // Formwork: no pointer parallax
      pointer.sx += (pointer.x - pointer.sx) * (1 - Math.exp(-4 * dt));
      pointer.sy += (pointer.y - pointer.sy) * (1 - Math.exp(-4 * dt));
      pos.x += pointer.sx * 0.25; pos.y -= pointer.sy * 0.15;
    }
    camera.position.copy(pos);
    camera.fov = fov;
    camera.lookAt(tgt);
    // compose the subject right of centre on wide screens, leaving the left for the words
    const w = innerWidth, h = innerHeight;
    // phones: the words sit low, so lift the subject into the upper half instead
    if (w >= 760) camera.setViewOffset(w, h, -w * shift, h * shiftY, w, h); else camera.setViewOffset(w, h, 0, h * shiftY, w, h);
    camera.updateProjectionMatrix();

    main.setVector(arrowAt(progress, time));
    const gateVis = Math.max(0, 1 - Math.abs(progress - 2.6) * 1.2);
    for (const b of [floatH, floatX]) {
      b.visible = gateVis > 0.02;
      b.scale.setScalar((0.6 + 0.4 * gateVis) * 0.8);

    }

    renderer.render(scene, camera);
  }
  render();

  return {
    setProgress(p) { progress = p; },
    setRunning(on) { running = on; },
    dispose() {
      cancelAnimationFrame(raf); removeEventListener('resize', resize);
      scene.traverse((o) => { o.geometry?.dispose?.(); if (o.material) { o.material.map?.dispose?.(); o.material.dispose?.(); } });
      renderer.dispose();
    },
  };
}
