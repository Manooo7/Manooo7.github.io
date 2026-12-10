// One Bloch sphere as a Three.js group, shared by the scroll world, the Bloch tool and the composer.
//
// Bloch coordinates (x, y, z): z up (|0>), x toward the viewer (|+>), y to the right (|+i>).
// Three.js is y-up, so a Bloch vector (bx, by, bz) is drawn at three (by, bz, bx).
import * as THREE from 'three';

export const COLORS = {
  ink: 0x111114,     // --color-ink
  ink2: 0x2a2926,    // --color-ink-2
  signal: 0xf65311,  // --color-accent, safety orange: the qubit's state
  phase: 0x2a2926,   // Formwork has one accent: the phase arc is ink-2
  paper: 0xadaaa5,   // --color-paper, cast concrete
  clay: 0xc6c4bf,    // --color-plate
};

export const toThree = ([bx, by, bz], r = 1) => new THREE.Vector3(by * r, bz * r, bx * r);
export const fromThree = (v) => [v.z, v.x, v.y];

// Text sprite (|0⟩, labels) drawn on a canvas; crisp at 2x.
export function textSprite(text, { size = 0.16, color = '#111114', font = '500 56px "JetBrains Mono", ui-monospace, monospace' } = {}) {
  const c = document.createElement('canvas');
  const ctx = c.getContext('2d');
  ctx.font = font;
  const w = Math.ceil(ctx.measureText(text).width) + 24;
  c.width = w; c.height = 80;
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, w / 2, 42);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
  const s = new THREE.Sprite(mat);
  s.scale.set((size * w) / 80, size, 1);
  s.renderOrder = 10;
  return s;
}

export function createBlochModel({ radius = 1, labels = true, detail = 1, glass = true } = {}) {
  const r = radius;
  const group = new THREE.Group();
  group.name = 'bloch';

  // the shell: a faint glass ball so the inside reads, with a soft rim
  const shellMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff, roughness: 0.18, metalness: 0, transmission: 0, transparent: true,
    opacity: glass ? 0.16 : 0.08, clearcoat: 1, clearcoatRoughness: 0.2, depthWrite: false, side: THREE.FrontSide,
  });
  const shell = new THREE.Mesh(new THREE.SphereGeometry(r, 64 * detail, 48 * detail), shellMat);
  shell.name = 'shell';
  shell.renderOrder = 1;
  group.add(shell);

  // rings: the equator in ink, two meridians lighter
  const ringMat = (opacity) => new THREE.MeshBasicMaterial({ color: COLORS.ink, transparent: true, opacity });
  const tube = r * 0.006;
  const equator = new THREE.Mesh(new THREE.TorusGeometry(r, tube * 1.3, 8, 160), ringMat(0.55));
  equator.rotation.x = Math.PI / 2;
  group.add(equator);
  const m1 = new THREE.Mesh(new THREE.TorusGeometry(r, tube, 8, 160), ringMat(0.22));
  group.add(m1);
  const m2 = new THREE.Mesh(new THREE.TorusGeometry(r, tube, 8, 160), ringMat(0.22));
  m2.rotation.y = Math.PI / 2;
  group.add(m2);

  // axes through the centre
  const axisMat = new THREE.MeshBasicMaterial({ color: COLORS.ink, transparent: true, opacity: 0.35 });
  const axisGeo = new THREE.CylinderGeometry(r * 0.004, r * 0.004, r * 2.36, 6);
  for (const rot of [[0, 0, 0], [0, 0, Math.PI / 2], [Math.PI / 2, 0, 0]]) {
    const a = new THREE.Mesh(axisGeo, axisMat);
    a.rotation.set(...rot);
    group.add(a);
  }
  group.add(new THREE.Mesh(new THREE.SphereGeometry(r * 0.025, 16, 12), new THREE.MeshBasicMaterial({ color: COLORS.ink })));

  if (labels) {
    const L = [
      ['|0⟩', [0, 0, 1]], ['|1⟩', [0, 0, -1]], ['|+⟩', [1, 0, 0]],
      ['|−⟩', [-1, 0, 0]], ['|+i⟩', [0, 1, 0]], ['|−i⟩', [0, -1, 0]],
    ];
    for (const [t, v] of L) {
      const s = textSprite(t, { size: r * 0.15 });
      s.position.copy(toThree(v, r * 1.3));
      group.add(s);
    }
  }

  // the state arrow
  const arrow = new THREE.Group();
  arrow.name = 'arrow';
  const arrowMat = new THREE.MeshStandardMaterial({ color: COLORS.signal, roughness: 0.38, metalness: 0.05 });
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.022, r * 0.022, r * 0.86, 20), arrowMat);
  shaft.position.y = r * 0.43;
  shaft.castShadow = true;
  const head = new THREE.Mesh(new THREE.ConeGeometry(r * 0.06, r * 0.16, 28), arrowMat);
  head.position.y = r * 0.92;
  head.castShadow = true;
  arrow.add(shaft, head);
  group.add(arrow);

  // the handle at the tip (bigger than it looks, for pointer picking)
  const tip = new THREE.Mesh(new THREE.SphereGeometry(r * 0.075, 24, 16), new THREE.MeshStandardMaterial({ color: COLORS.signal, roughness: 0.3 }));
  tip.name = 'tip';
  group.add(tip);
  // an entangled qubit has no arrow: a dot at the centre says its state is there, with no direction
  const centre = new THREE.Mesh(new THREE.SphereGeometry(r * 0.06, 24, 16), tip.material);
  centre.name = 'centre';
  centre.visible = false;
  group.add(centre);
  const tipHit = new THREE.Mesh(new THREE.SphereGeometry(r * 0.16, 12, 8), new THREE.MeshBasicMaterial({ visible: false }));
  tipHit.name = 'tipHit';
  group.add(tipHit);

  // guides: the drop line to the equator, and the theta and phi arcs
  const guideMat = new THREE.LineDashedMaterial({ color: COLORS.signal, dashSize: r * 0.04, gapSize: r * 0.03, transparent: true, opacity: 0.7 });
  const drop = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), guideMat);
  group.add(drop);
  const thetaArc = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: COLORS.signal, transparent: true, opacity: 0.85 }));
  const phiArc = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: COLORS.phase, transparent: true, opacity: 0.9 }));
  group.add(thetaArc, phiArc);

  // a trail of recent positions (used to show a gate's rotation path)
  const trail = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: COLORS.signal, transparent: true, opacity: 0.45 }));
  group.add(trail);
  let trailPts = [];

  const up = new THREE.Vector3(0, 1, 0);
  let current = [0, 0, 1];
  let guides = true;

  function arcPoints(fn, steps = 48) {
    const pts = [];
    for (let i = 0; i <= steps; i++) pts.push(fn(i / steps));
    return pts;
  }

  function setVector(v) {
    current = v.slice();
    const len = Math.hypot(...v);
    const dir = len > 1e-6 ? toThree(v).normalize() : up.clone();
    arrow.quaternion.setFromUnitVectors(up, dir);
    arrow.scale.setScalar(Math.max(len, 0.0001));
    arrow.visible = len > 0.02;
    const tipPos = dir.clone().multiplyScalar(r * len);
    tip.position.copy(tipPos);
    tipHit.position.copy(tipPos);
    tip.visible = len > 0.02;
    centre.visible = len <= 0.02;

    const show = guides && len > 0.05;
    drop.visible = thetaArc.visible = phiArc.visible = show;
    if (show) {
      const floor = new THREE.Vector3(tipPos.x, 0, tipPos.z);
      drop.geometry.setFromPoints([tipPos, floor]);
      drop.computeLineDistances();
      const theta = Math.acos(Math.max(-1, Math.min(1, v[2] / len)));
      let phi = Math.atan2(v[1], v[0]);
      if (phi < 0) phi += Math.PI * 2;
      const ra = r * 0.32;
      thetaArc.geometry.setFromPoints(arcPoints((t) => {
        const th = theta * t;
        return toThree([Math.sin(th) * Math.cos(phi), Math.sin(th) * Math.sin(phi), Math.cos(th)], ra);
      }));
      const rp = r * 0.24;
      phiArc.geometry.setFromPoints(arcPoints((t) => toThree([Math.cos(phi * t), Math.sin(phi * t), 0], rp)));
    }
    return current;
  }

  function pushTrail(v) {
    trailPts.push(toThree(v, r * Math.max(0.0001, Math.hypot(...v))));
    if (trailPts.length > 240) trailPts.shift();
    trail.geometry.setFromPoints(trailPts);
  }
  function clearTrail() { trailPts = []; trail.geometry.setFromPoints([]); }

  setVector(current);

  return {
    group, shell, tip, tipHit, arrow,
    setVector, pushTrail, clearTrail,
    get vector() { return current.slice(); },
    setGuides(on) { guides = on; setVector(current); },
    dispose() {
      group.traverse((o) => { o.geometry?.dispose?.(); if (o.material) { o.material.map?.dispose?.(); o.material.dispose?.(); } });
    },
  };
}

// Rotate a Bloch vector about a unit axis by an angle (Rodrigues).
export function rotateVec(v, axis, angle) {
  const [x, y, z] = v, [a, b, c] = axis;
  const cos = Math.cos(angle), sin = Math.sin(angle), dot = a * x + b * y + c * z;
  return [
    x * cos + (b * z - c * y) * sin + a * dot * (1 - cos),
    y * cos + (c * x - a * z) * sin + b * dot * (1 - cos),
    z * cos + (a * y - b * x) * sin + c * dot * (1 - cos),
  ];
}

// Each single-qubit gate as a rotation of the Bloch vector: [axis, angle].
const H_AXIS = [Math.SQRT1_2, 0, Math.SQRT1_2];
export function gateRotation(type, angleDeg = 90) {
  const a = (angleDeg * Math.PI) / 180;
  switch (type) {
    case 'X': return [[1, 0, 0], Math.PI];
    case 'Y': return [[0, 1, 0], Math.PI];
    case 'Z': return [[0, 0, 1], Math.PI];
    case 'H': return [H_AXIS, Math.PI];
    case 'S': return [[0, 0, 1], Math.PI / 2];
    case 'SDG': return [[0, 0, 1], -Math.PI / 2];
    case 'T': return [[0, 0, 1], Math.PI / 4];
    case 'TDG': return [[0, 0, 1], -Math.PI / 4];
    case 'RX': return [[1, 0, 0], a];
    case 'RY': return [[0, 1, 0], a];
    case 'RZ': return [[0, 0, 1], a];
    default: return [[0, 0, 1], 0];
  }
}
