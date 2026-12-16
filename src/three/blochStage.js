// The interactive Bloch sphere for /bloch/: drag the red tip (or anywhere on the ball) to set the
// state; drag outside it to turn the view; gates rotate the arrow along their real path, and the whole route
// since its start stays drawn as one line (ink dots where each gate ends).
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createBlochModel, fromThree, toThree, COLORS } from './blochModel.js';
import { pointAlong } from '../lib/circuit.js';
import { createRenderer, markNo3D } from './webgl.js';

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export function createBlochStage(canvas, { onChange = () => {}, onDragState = () => {} } = {}) {
  const renderer = createRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  if (!renderer) {
    // no 3D: keep the state, so the gates, sliders and readouts still work as text
    markNo3D(canvas.parentElement);
    let current = [0, 0, 1];
    const setState = (v) => { current = v.slice(); onChange(current.slice(), false); };
    return {
      set: setState,
      setPath() {},
      animatePath: (path) => { if (path.length) setState(path[path.length - 1]); return Promise.resolve(true); },
      get vector() { return current.slice(); },
      resetView() {}, setGuides() {}, dispose() {},
      COLORS,
    };
  }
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

  // the route: an orange line and ink dots at each gate's end
  const routeLine = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: COLORS.signal, transparent: true, opacity: 0.85 }));
  const routeDots = new THREE.Group();
  const dotGeometry = new THREE.SphereGeometry(0.03, 12, 8);
  const dotMaterial = new THREE.MeshBasicMaterial({ color: COLORS.ink });
  scene.add(routeLine, routeDots);
  // draw path[0..upto] (upto may be fractional while the arrow moves), with the dots already passed
  function drawRoute(path, marks, upto = path.length - 1) {
    const whole = Math.floor(upto);
    const pts = path.slice(0, whole + 1).map((v) => toThree(v));
    if (upto > whole) pts.push(toThree(pointAlong(path, upto)));
    routeLine.geometry.dispose();
    routeLine.geometry = new THREE.BufferGeometry().setFromPoints(pts.length > 1 ? pts : []);
    routeDots.clear();
    for (const i of marks) {
      if (i > upto + 1e-9) break;
      const d = new THREE.Mesh(dotGeometry, dotMaterial);
      d.position.copy(toThree(path[i]));
      routeDots.add(d);
    }
  }
  function clearRoute() { drawRoute([], []); }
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
      stopAnim();
      clearRoute();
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

  // move the arrow along path[from..end] with the line growing behind it; resolves true at the end, false if stopped
  let anim = 0, finish = null;
  function stopAnim() {
    cancelAnimationFrame(anim);
    anim = 0;
    if (finish) { const f = finish; finish = null; f(false); } // stopped early: resolves false
  }
  function animatePath(path, marks, from = 0) {
    stopAnim();
    const last = path.length - 1;
    from = Math.max(0, Math.min(from, last));
    if (reduced() || from >= last) { drawRoute(path, marks); set(path[last]); return Promise.resolve(true); }
    // about 0.9 s for one gate, quicker per gate for a long replay, never more than 4 s
    const ms = Math.min(4000, Math.max(900, (last - from) * 22));
    return new Promise((resolve) => {
      finish = resolve;
      let t0 = null;
      drawRoute(path, marks, from);
      model.setVector(path[from]);
      const step = (now) => {
        if (t0 === null) t0 = now;
        const k = Math.max(0, Math.min(1, (now - t0) / ms));
        const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
        const at = from + (last - from) * e;
        drawRoute(path, marks, at);
        model.setVector(pointAlong(path, at));
        if (k < 1) anim = requestAnimationFrame(step);
        else { anim = 0; finish = null; set(path[last]); resolve(true); }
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
    set: (v) => { stopAnim(); clearRoute(); set(v); },
    setPath: (path, marks) => drawRoute(path, marks),
    animatePath,
    get vector() { return model.vector; },
    resetView() { camera.position.set(3.4, 2.2, 4.6); controls.target.set(0, 0, 0); controls.update(); },
    setGuides: (on) => model.setGuides(on),
    dispose() {
      cancelAnimationFrame(raf); cancelAnimationFrame(anim); ro.disconnect(); io.disconnect(); controls.dispose();
      canvas.removeEventListener('pointerdown', onDown); canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp); canvas.removeEventListener('pointercancel', onUp);
      routeLine.geometry.dispose(); routeLine.material.dispose(); dotGeometry.dispose(); dotMaterial.dispose();
      model.dispose(); renderer.dispose();
    },
    COLORS,
  };
}
