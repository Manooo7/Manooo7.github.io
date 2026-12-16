// When a browser has 3D graphics (WebGL) switched off, or the graphics chip refuses a new context, Three.js
// throws while creating its renderer. Without this the whole page goes blank. With it, the scene is replaced
// by a stand-in that draws nothing, a short note takes the picture's place, and the rest of the page works.
import * as THREE from 'three';

export function createRenderer(options) {
  try { return new THREE.WebGLRenderer(options); } catch { return null; }
}

// the note is drawn by CSS ([data-no3d] in site.css), so React's own elements are left untouched
export function markNo3D(el) { el?.setAttribute('data-no3d', ''); }

// a scene that accepts every call and does nothing
export function noScene() {
  return new Proxy({}, { get: (_, key) => (key === 'then' ? undefined : () => {}) });
}
