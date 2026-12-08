// Up to six small Bloch spheres drawn by ONE WebGL renderer (scissored viewports), one per qubit.
// The canvas covers a container; each sphere draws into the rectangle of its own cell element.
// Dragging any sphere turns all of them together, so they stay comparable.
import * as THREE from 'three';
import { createBlochModel } from './blochModel.js';

export function createMultiBloch(canvas, container) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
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
    return { scene, model };
  }

  function setCount(n, cells) {
    while (spheres.length > n) { const s = spheres.pop(); s.model.dispose(); }
    while (spheres.length < n) spheres.push(makeScene());
    spheres.forEach((s, i) => { s.cell = cells[i]; });
    needs = true;
  }

  function setVectors(vs) {
    vs.forEach((v, i) => spheres[i]?.model.setVector(v));
    needs = true;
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
    setCount, setVectors,
    refresh() { needs = true; },
    dispose() {
      cancelAnimationFrame(raf); ro.disconnect(); window.removeEventListener('resize', onScroll);
      container.removeEventListener('pointerdown', onDown); container.removeEventListener('pointermove', onMove);
      container.removeEventListener('pointerup', onUp); container.removeEventListener('pointercancel', onUp);
      spheres.forEach((s) => s.model.dispose()); renderer.dispose();
    },
  };
}
