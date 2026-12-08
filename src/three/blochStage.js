// The interactive Bloch sphere for /bloch/: drag the red tip (or anywhere on the ball) to set the
// state; drag outside it to turn the view; gates rotate the arrow along their real path.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createBlochModel, fromThree, rotateVec, COLORS } from './blochModel.js';

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export function createBlochStage(canvas, { onChange = () => {}, onDragState = () => {} } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100);
  camera.position.set(3.4, 2.2, 4.6);

  scene.add(new THREE.HemisphereLight(0xffffff, 0xd9d2c4, 1.25));
  const key = new THREE.DirectionalLight(0xfff6ea, 2.2);
  key.position.set(3, 6, 4);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.near = 1; key.shadow.camera.far = 20;
  key.shadow.camera.left = -3; key.shadow.camera.right = 3; key.shadow.camera.top = 3; key.shadow.camera.bottom = -3;
  key.shadow.radius = 6;
  scene.add(key);

  // a soft contact shadow on an invisible floor under the ball
  const floor = new THREE.Mesh(new THREE.CircleGeometry(3, 64), new THREE.ShadowMaterial({ opacity: 0.12 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -1.45;
  floor.receiveShadow = true;
  scene.add(floor);

  const model = createBlochModel({ radius: 1 });
  scene.add(model.group);
  // a hidden sphere slightly bigger than the shell catches drags anywhere on the ball
  const pickSphere = new THREE.Mesh(new THREE.SphereGeometry(1.0, 48, 32), new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide }));
  scene.add(pickSphere);

  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.enablePan = false;
  controls.minDistance = 3.2;
  controls.maxDistance = 9;
  controls.target.set(0, 0, 0);

  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  let dragging = false;
  let hoverTip = false;

  function pick(e) {
    const rect = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
  }
  function vectorFromPointer() {
    const hits = ray.intersectObject(pickSphere, false);
    if (hits.length) return fromThree(hits[0].point.clone().normalize());
    // outside the ball: use the closest point on the ball to the ray, so a drag past the rim keeps working
    const closest = new THREE.Vector3();
    ray.ray.closestPointToPoint(new THREE.Vector3(), closest);
    return fromThree(closest.normalize());
  }

  function onDown(e) {
    pick(e);
    const onTip = ray.intersectObject(model.tipHit, false).length > 0;
    const onBall = ray.intersectObject(pickSphere, false).length > 0;
    if (onTip || onBall) {
      dragging = true;
      controls.enabled = false;
      canvas.setPointerCapture(e.pointerId);
      onDragState(true);
      cancelAnimationFrame(anim);
      model.clearTrail();
      set(vectorFromPointer(), true);
      e.preventDefault();
    }
  }
  function onMove(e) {
    pick(e);
    if (dragging) { set(vectorFromPointer(), true); return; }
    const h = ray.intersectObject(model.tipHit, false).length > 0 || ray.intersectObject(pickSphere, false).length > 0;
    if (h !== hoverTip) { hoverTip = h; canvas.style.cursor = h ? 'crosshair' : 'grab'; }
  }
  function onUp(e) {
    if (!dragging) return;
    dragging = false;
    controls.enabled = true;
    try { canvas.releasePointerCapture(e.pointerId); } catch {}
    onDragState(false);
  }
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onUp);
  canvas.style.touchAction = 'none';
  canvas.style.cursor = 'grab';

  function set(v, fromUser = false) {
    model.setVector(v);
    onChange(v, fromUser);
  }

  // animate a rotation about an axis (a gate), drawing its path
  let anim = 0;
  function rotate(axis, angle, { duration = 900 } = {}) {
    cancelAnimationFrame(anim);
    const start = model.vector;
    const end = rotateVec(start, axis, angle);
    if (reduced() || Math.abs(angle) < 1e-9) { model.clearTrail(); set(end); return Promise.resolve(end); }
    model.clearTrail();
    const ms = duration * Math.min(1, 0.45 + Math.abs(angle) / Math.PI * 0.55);
    return new Promise((resolve) => {
      const t0 = performance.now();
      const step = (now) => {
        const k = Math.min(1, (now - t0) / ms);
        const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
        const v = rotateVec(start, axis, angle * e);
        model.setVector(v);
        model.pushTrail(v);
        if (k < 1) anim = requestAnimationFrame(step);
        else { set(end); resolve(end); }
      };
      anim = requestAnimationFrame(step);
    });
  }

  function resize() {
    const r = canvas.getBoundingClientRect();
    const w = Math.max(1, r.width), h = Math.max(1, r.height);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // keep the whole ball and its labels in view on tall screens
    camera.fov = w / h < 0.8 ? 46 : 34;
    camera.updateProjectionMatrix();
  }
  const ro = new ResizeObserver(resize);
  ro.observe(canvas);
  resize();

  let raf = 0, visible = true;
  const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; });
  io.observe(canvas);
  function loop() {
    raf = requestAnimationFrame(loop);
    if (!visible || document.hidden) return;
    controls.update();
    renderer.render(scene, camera);
  }
  loop();

  return {
    set: (v) => { cancelAnimationFrame(anim); model.clearTrail(); set(v); },
    rotate,
    get vector() { return model.vector; },
    resetView() { camera.position.set(3.4, 2.2, 4.6); controls.target.set(0, 0, 0); controls.update(); },
    setGuides: (on) => model.setGuides(on),
    dispose() {
      cancelAnimationFrame(raf); cancelAnimationFrame(anim); ro.disconnect(); io.disconnect(); controls.dispose();
      canvas.removeEventListener('pointerdown', onDown); canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp); canvas.removeEventListener('pointercancel', onUp);
      model.dispose(); renderer.dispose();
    },
    COLORS,
  };
}
