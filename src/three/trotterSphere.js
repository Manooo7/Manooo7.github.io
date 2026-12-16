// A Bloch sphere for the Trotter page: the exact path (ink), the Trotter path (signal colour) and the
// Hamiltonian's rotation axis (teal, dashed). Drag to turn the view.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createBlochModel, toThree, COLORS } from './blochModel.js';
import { createRenderer, markNo3D, noScene } from './webgl.js';

export function createTrotterSphere(canvas) {
  const renderer = createRenderer({ canvas, antialias: true, alpha: true });
  if (!renderer) { markNo3D(canvas.parentElement); return noScene(); }
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 50);
  camera.position.set(3.3, 2.3, 4.4);
  scene.add(new THREE.HemisphereLight(0xffffff, 0xd9d2c4, 1.4));
  const key = new THREE.DirectionalLight(0xfff6ea, 1.8);
  key.position.set(3, 5, 4);
  scene.add(key);

  const model = createBlochModel({ radius: 1 });
  model.setGuides(false);
  scene.add(model.group);

  const exactLine = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: COLORS.ink, transparent: true, opacity: 0.75 }));
  const trotterLine = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: COLORS.signal }));
  const axisLine = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineDashedMaterial({ color: COLORS.phase, dashSize: 0.06, gapSize: 0.05 }));
  const exactEnd = new THREE.Mesh(new THREE.SphereGeometry(0.06, 20, 14), new THREE.MeshStandardMaterial({ color: COLORS.ink }));
  scene.add(exactLine, trotterLine, axisLine, exactEnd);

  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.enablePan = false;
  controls.minDistance = 3.2;
  controls.maxDistance = 9;

  function set({ exact, trotter, axis }) {
    exactLine.geometry.setFromPoints(exact.map((v) => toThree(v)));
    trotterLine.geometry.setFromPoints(trotter.map((v) => toThree(v)));
    const a = toThree(axis).normalize().multiplyScalar(1.25);
    axisLine.geometry.setFromPoints([a.clone().negate(), a]);
    axisLine.computeLineDistances();
    exactEnd.position.copy(toThree(exact[exact.length - 1]));
    model.setVector(trotter[trotter.length - 1]);
  }

  function resize() {
    const r = canvas.getBoundingClientRect();
    renderer.setSize(Math.max(1, r.width), Math.max(1, r.height), false);
    camera.aspect = Math.max(1, r.width) / Math.max(1, r.height);
    camera.updateProjectionMatrix();
  }
  const ro = new ResizeObserver(resize);
  ro.observe(canvas);
  resize();

  let raf = 0;
  const loop = () => { raf = requestAnimationFrame(loop); if (document.hidden) return; controls.update(); renderer.render(scene, camera); };
  loop();

  return {
    set,
    dispose() { cancelAnimationFrame(raf); ro.disconnect(); controls.dispose(); model.dispose(); renderer.dispose(); },
  };
}
