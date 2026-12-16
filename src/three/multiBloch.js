// Up to six small Bloch spheres drawn by ONE WebGL renderer (scissored viewports), one per qubit.
// The canvas covers a container; each sphere draws into the rectangle of its own cell element.
// Dragging any sphere turns all of them together, so they stay comparable.
// Each sphere also draws its qubit's path through the circuit (an orange line, ink dots at the end of each of
// its steps), and the arrows can glide along those paths.
import * as THREE from 'three';
import { createBlochModel, toThree, COLORS } from './blochModel.js';
import { pointAlong } from '../lib/circuit.js';
import { createRenderer, markNo3D, noScene } from './webgl.js';

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const MS_PER_POINT = 25, MAX_GLIDE_MS = 2400;
const dotGeometry = new THREE.SphereGeometry(0.035, 12, 8);
const dotMaterial = new THREE.MeshBasicMaterial({ color: COLORS.ink });

export function createMultiBloch(canvas, container) {
  const renderer = createRenderer({ canvas, antialias: true, alpha: true });
  if (!renderer) { markNo3D(container); return noScene(); }
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setScissorTest(true);

  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
  let az = 0.62, el = 0.38;
  const placeCamera = () => {
    const d = 5.4;
    camera.position.set(Math.sin(az) * Math.cos(el) * d, Math.sin(el) * d, Math.cos(az) * Math.cos(el) * d);
    camera.lookAt(0, 0, 0);
  };
  placeCamera();

  const spheres = []; // { scene, model, cell }
  function makeScene() {
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xffffff, 0xd9d2c4, 1.4));
    const key = new THREE.DirectionalLight(0xfff6ea, 1.8);
    key.position.set(3, 5, 4);
    scene.add(key);
    const model = createBlochModel({ radius: 1, labels: true, detail: 0.6 });
    model.setGuides(false);
    scene.add(model.group);
    const line = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: COLORS.signal, transparent: true, opacity: 0.85 }));
    const dots = new THREE.Group();
    scene.add(line, dots);
    return { scene, model, line, dots, path: null };
  }

  function disposeScene(s) {
    s.model.dispose();
    s.line.geometry.dispose();
    s.line.material.dispose();
  }

  function setCount(n, cells) {
    stopGlide();
    while (spheres.length > n) disposeScene(spheres.pop());
    while (spheres.length < n) spheres.push(makeScene());
    spheres.forEach((s, i) => { s.cell = cells[i]; });
    needs = true;
  }

  function setVectors(vs) {
    stopGlide();
    vs.forEach((v, i) => spheres[i]?.model.setVector(v));
    needs = true;
  }

  // paths[q] is a list of Bloch vectors (inside points stay inside); marks[q] are indices into it
  function setPaths(paths, marks) {
    stopGlide();
    spheres.forEach((s, q) => {
      const path = paths[q] || [];
      s.path = path;
      s.line.geometry.dispose();
      s.line.geometry = new THREE.BufferGeometry().setFromPoints(path.length > 1 ? path.map((v) => toThree(v)) : []);
      s.dots.clear();
      for (const i of marks[q] || []) {
        if (!path[i]) continue;
        const d = new THREE.Mesh(dotGeometry, dotMaterial);
        d.position.copy(toThree(path[i]));
        s.dots.add(d);
      }
      if (path.length) s.model.setVector(path[path.length - 1]);
    });
    needs = true;
  }

  // move every arrow along its path from index `from` to the end; any other update stops it at the end
  let glideRaf = 0;
  function stopGlide() {
    if (!glideRaf) return;
    cancelAnimationFrame(glideRaf);
    glideRaf = 0;
    spheres.forEach((s) => { if (s.path?.length) s.model.setVector(s.path[s.path.length - 1]); });
    needs = true;
  }
  function glide(from = 0) {
    stopGlide();
    const last = Math.max(0, ...spheres.map((s) => (s.path?.length || 1) - 1));
    from = Math.max(0, Math.min(from, last));
    if (reduced() || from >= last) return;
    const ms = Math.min(MAX_GLIDE_MS, (last - from) * MS_PER_POINT);
    const place = (at) => {
      for (const s of spheres) if (s.path?.length) s.model.setVector(pointAlong(s.path, at));
      needs = true;
    };
    // start at `from` now, so the next frame never shows the arrows at the end first
    place(from);
    let t0 = null;
    const step = (now) => {
      if (t0 === null) t0 = now; // time from the first frame: a frame stamp can be earlier than performance.now()
      const k = Math.max(0, Math.min(1, (now - t0) / ms));
      place(from + (last - from) * k);
      glideRaf = k < 1 ? requestAnimationFrame(step) : 0;
    };
    glideRaf = requestAnimationFrame(step);
  }

  // drag to turn every sphere
  let drag = null;
  const onDown = (e) => { drag = { x: e.clientX, y: e.clientY, az, el }; container.setPointerCapture?.(e.pointerId); };
  const onMove = (e) => {
    if (!drag) return;
    az = drag.az - (e.clientX - drag.x) * 0.01;
    el = Math.max(-1.2, Math.min(1.3, drag.el + (e.clientY - drag.y) * 0.01));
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
    if (canvas.width !== Math.round(w * renderer.getPixelRatio()) || canvas.height !== Math.round(h * renderer.getPixelRatio())) renderer.setSize(w, h, false);
    renderer.setScissor(0, 0, w, h);
    renderer.clear();
    for (const s of spheres) {
      if (!s.cell) continue;
      const r = s.cell.getBoundingClientRect();
      const x = r.left - box.left, y = h - (r.bottom - box.top);
      if (r.width < 2 || r.height < 2) continue;
      renderer.setViewport(x, y, r.width, r.height);
      renderer.setScissor(x, y, r.width, r.height);
      camera.aspect = r.width / r.height;
      camera.updateProjectionMatrix();
      renderer.render(s.scene, camera);
    }
  }
  render();
  const onScroll = () => { needs = true; };
  window.addEventListener('resize', onScroll);

  return {
    setCount, setVectors, setPaths, glide,
    refresh() { needs = true; },
    dispose() {
      cancelAnimationFrame(raf); cancelAnimationFrame(glideRaf); ro.disconnect(); window.removeEventListener('resize', onScroll);
      container.removeEventListener('pointerdown', onDown); container.removeEventListener('pointermove', onMove);
      container.removeEventListener('pointerup', onUp); container.removeEventListener('pointercancel', onUp);
      spheres.forEach(disposeScene); renderer.dispose();
    },
  };
}
