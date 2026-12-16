// The VQE energy landscape: E(θ1, θ2) as a 3D surface you can turn.
// The grid comes from landscape() in src/lib/vqe.js (row i = θ1, column j = θ2, row-major heights).
// Low energy is dark (ink), high energy is light (concrete); an ink wire every few rows shows the shape;
// the current dials are an orange ball on the surface and the optimiser's path an orange line.
// It renders only when something changes, and never turns by itself.
import * as THREE from 'three';
import { COLORS, textSprite } from './blochModel.js';
import { createRenderer, markNo3D, noScene } from './webgl.js';

const SPAN = 2; // the surface covers −1..1 in x and z
const HEIGHT = 0.9; // lowest to highest energy

export function createLandscape(canvas, container) {
  const renderer = createRenderer({ canvas, antialias: true, alpha: true });
  if (!renderer) { markNo3D(container); return noScene(); }
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0xcfc8bb, 1.5));
  const key = new THREE.DirectionalLight(0xfff6ea, 1.6);
  key.position.set(2, 4, 3);
  scene.add(key);

  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 50);
  let az = 0.75, el = 0.62;
  const placeCamera = () => {
    const d = 5.2;
    camera.position.set(Math.sin(az) * Math.cos(el) * d, Math.sin(el) * d + 0.2, Math.cos(az) * Math.cos(el) * d);
    camera.lookAt(0, HEIGHT * 0.35, 0);
  };
  placeCamera();

  const world = new THREE.Group();
  scene.add(world);
  // the floor: an ink outline under the surface, with axis names (the page states the range)
  const floor = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(SPAN, 0.001, SPAN)),
    new THREE.LineBasicMaterial({ color: COLORS.ink, transparent: true, opacity: 0.55 }),
  );
  world.add(floor);
  const labels = [];
  const label = (text, pos) => { const s = textSprite(text, { size: 0.13 }); s.position.copy(pos); world.add(s); labels.push(s); return s; };
  const nameA = label('θ₁', new THREE.Vector3(0, -0.02, SPAN / 2 + 0.28));
  const nameB = label('θ₂', new THREE.Vector3(SPAN / 2 + 0.28, -0.02, 0));
  // rename the two axes (step 8 shows any two dials)
  function setAxes([a, b]) {
    for (const [sprite, text] of [[nameA, a], [nameB, b]]) {
      const fresh = textSprite(text, { size: 0.13 });
      sprite.material.map?.dispose(); sprite.material.dispose();
      sprite.material = fresh.material; sprite.scale.copy(fresh.scale);
    }
    needs = true;
  }

  let grid = null, surface = null, wires = null;
  const marker = new THREE.Mesh(new THREE.SphereGeometry(0.055, 24, 16), new THREE.MeshStandardMaterial({ color: COLORS.signal, roughness: 0.35 }));
  marker.visible = false;
  world.add(marker);
  const pathLine = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: COLORS.signal }));
  world.add(pathLine);
  let markerAt = null, pathAt = [];

  // θ1 runs along x (rows), θ2 along z (columns)
  const toX = (a) => ((a - grid.range[0]) / (grid.range[1] - grid.range[0])) * SPAN - SPAN / 2;
  const toY = (e) => ((e - grid.min) / ((grid.max - grid.min) || 1)) * HEIGHT;
  const inside = ([a, b]) => a >= grid.range[0] - 1e-9 && a <= grid.range[1] + 1e-9 && b >= grid.range[0] - 1e-9 && b <= grid.range[1] + 1e-9;
  // bilinear height of the grid at (a, b)
  function heightAt(a, b) {
    const n = grid.size, f = (v) => ((v - grid.range[0]) / (grid.range[1] - grid.range[0])) * (n - 1);
    const fi = Math.min(n - 1, Math.max(0, f(a))), fj = Math.min(n - 1, Math.max(0, f(b)));
    const i0 = Math.min(n - 2, Math.floor(fi)), j0 = Math.min(n - 2, Math.floor(fj)), ti = fi - i0, tj = fj - j0;
    const z = (i, j) => grid.z[i * n + j];
    return (1 - ti) * ((1 - tj) * z(i0, j0) + tj * z(i0, j0 + 1)) + ti * ((1 - tj) * z(i0 + 1, j0) + tj * z(i0 + 1, j0 + 1));
  }
  const point = ([a, b], lift = 0) => new THREE.Vector3(toX(a), toY(heightAt(a, b)) + lift, toX(b));

  function setSurface(g) {
    grid = g;
    if (surface) { world.remove(surface, wires); surface.geometry.dispose(); wires.geometry.dispose(); }
    const n = g.size, pos = new Float32Array(n * n * 3), col = new Float32Array(n * n * 3);
    const low = new THREE.Color(COLORS.ink2), high = new THREE.Color(COLORS.clay), c = new THREE.Color();
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const k = i * n + j, t = (g.z[k] - g.min) / ((g.max - g.min) || 1);
      pos.set([(i / (n - 1)) * SPAN - SPAN / 2, t * HEIGHT, (j / (n - 1)) * SPAN - SPAN / 2], k * 3);
      c.copy(low).lerp(high, Math.pow(t, 0.6));
      col.set([c.r, c.g, c.b], k * 3);
    }
    const idx = [];
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < n - 1; j++) {
      const a = i * n + j, b = a + 1, d = a + n, e = d + 1;
      idx.push(a, d, b, b, d, e);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    surface = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }));
    // ink wires every 5th row and column, lifted a hair above the surface
    const lines = [], every = Math.max(1, Math.round((n - 1) / 12));
    const p = (i, j) => [pos[(i * n + j) * 3], pos[(i * n + j) * 3 + 1] + 0.004, pos[(i * n + j) * 3 + 2]];
    for (let i = 0; i < n; i += every) for (let j = 0; j < n - 1; j++) lines.push(...p(i, j), ...p(i, j + 1));
    for (let j = 0; j < n; j += every) for (let i = 0; i < n - 1; i++) lines.push(...p(i, j), ...p(i + 1, j));
    const wg = new THREE.BufferGeometry();
    wg.setAttribute('position', new THREE.Float32BufferAttribute(lines, 3));
    wires = new THREE.LineSegments(wg, new THREE.LineBasicMaterial({ color: COLORS.ink, transparent: true, opacity: 0.32 }));
    world.add(surface, wires);
    place();
  }
  function place() {
    if (!grid) return;
    marker.visible = !!markerAt && inside(markerAt);
    if (marker.visible) marker.position.copy(point(markerAt, 0.05));
    // one segment per step, skipped where the path leaves the range or wraps from +180° to −180°
    const pts = [];
    for (let k = 1; k < pathAt.length; k++) {
      const p = pathAt[k - 1], q = pathAt[k];
      if (!inside(p) || !inside(q) || Math.abs(p[0] - q[0]) > Math.PI || Math.abs(p[1] - q[1]) > Math.PI) continue;
      pts.push(point(p, 0.02), point(q, 0.02));
    }
    pathLine.geometry.dispose();
    pathLine.geometry = new THREE.BufferGeometry().setFromPoints(pts);
    pathLine.visible = pts.length > 1;
    needs = true;
  }
  function setMarker(ab) { markerAt = ab; place(); }
  function setPath(points) { pathAt = points || []; place(); }

  // drag to turn
  let drag = null;
  const onDown = (e) => { drag = { x: e.clientX, y: e.clientY, az, el }; container.setPointerCapture?.(e.pointerId); };
  const onMove = (e) => {
    if (!drag) return;
    az = drag.az - (e.clientX - drag.x) * 0.01;
    el = Math.max(0.12, Math.min(1.35, drag.el + (e.clientY - drag.y) * 0.01));
    placeCamera();
    needs = true;
  };
  const onUp = () => { drag = null; };
  container.addEventListener('pointerdown', onDown);
  container.addEventListener('pointermove', onMove);
  container.addEventListener('pointerup', onUp);
  container.addEventListener('pointercancel', onUp);

  let needs = true, raf = 0;
  const ro = new ResizeObserver(() => { needs = true; });
  ro.observe(container);
  function render() {
    raf = requestAnimationFrame(render);
    if (!needs || document.hidden) return;
    needs = false;
    const box = container.getBoundingClientRect();
    const w = Math.max(1, box.width), h = Math.max(1, box.height);
    const pr = renderer.getPixelRatio();
    if (canvas.width !== Math.round(w * pr) || canvas.height !== Math.round(h * pr)) renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
  }
  render();

  return {
    setSurface, setMarker, setPath, setAxes,
    refresh() { needs = true; },
    dispose() {
      cancelAnimationFrame(raf);
      ro.disconnect();
      container.removeEventListener('pointerdown', onDown);
      container.removeEventListener('pointermove', onMove);
      container.removeEventListener('pointerup', onUp);
      container.removeEventListener('pointercancel', onUp);
      scene.traverse((o) => { o.geometry?.dispose?.(); if (o.material) { o.material.map?.dispose?.(); o.material.dispose?.(); } });
      renderer.dispose();
    },
  };
}
