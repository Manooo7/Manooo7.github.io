// Single-qubit gates as rotations of the Bloch vector. Pure functions, no DOM or Three.js,
// shared by the Bloch sphere page, the scroll world and the composer's paths.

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
export const H_AXIS = [Math.SQRT1_2, 0, Math.SQRT1_2];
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

// The Bloch sphere page's whole route: from `start`, each gate turns the arrow about its axis, sampled in
// `samples` steps. `marks` are the indices where each gate ends (each is exactly the gate's full turn).
export function gatePath(start, gates = [], samples = 24) {
  const path = [start.slice()];
  const marks = [];
  let v = start;
  for (const g of gates) {
    const [axis, angle] = gateRotation(g.type, g.angle ?? 90);
    for (let k = 1; k <= samples; k++) path.push(rotateVec(v, axis, (angle * k) / samples));
    v = path[path.length - 1];
    marks.push(path.length - 1);
  }
  return { path, marks };
}
