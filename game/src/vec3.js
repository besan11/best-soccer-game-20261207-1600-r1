// Striker Valley — 3D math: tiny vector helpers and the perspective camera
// that turns world points into canvas pixels. No library: the whole
// projection is these few functions, shared by the renderer and the HUD.

export function v3(x = 0, y = 0, z = 0) {
  return { x, y, z };
}

export function sub(a, b) {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}

export function add(a, b) {
  return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z };
}

export function scale(a, s) {
  return { x: a.x * s, y: a.y * s, z: a.z * s };
}

export function dot(a, b) {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

export function cross(a, b) {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

export function length(a) {
  return Math.sqrt(a.x * a.x + a.y * a.y + a.z * a.z);
}

export function normalize(a) {
  const len = length(a) || 1;
  return { x: a.x / len, y: a.y / len, z: a.z / len };
}

// A camera is a position, a look-at target and a focal length in pixels.
// project() returns null for points behind the lens; projectGround()
// inverts the ray back onto the y=0 plane (mouse aiming).
export function makeCamera(fovDeg, screenW, screenH) {
  const fov = (fovDeg * Math.PI) / 180;
  const focal = (screenH * 0.5) / Math.tan(fov / 2);
  const cam = {
    pos: v3(0, 10, -20),
    target: v3(0, 0, 0),
    focal,
    w: screenW,
    h: screenH,
    forward: v3(0, 0, 1),
    right: v3(1, 0, 0),
    up: v3(0, 1, 0),
  };
  updateBasis(cam);
  return cam;
}

export function updateBasis(cam) {
  cam.forward = normalize(sub(cam.target, cam.pos));
  cam.right = normalize(cross(cam.forward, v3(0, 1, 0)));
  cam.up = cross(cam.right, cam.forward);
}

export function lookAt(cam, pos, target) {
  cam.pos = pos;
  cam.target = target;
  updateBasis(cam);
}

// Returns { sx, sy, depth, scale } or null when behind the camera.
export function project(cam, p) {
  const d = sub(p, cam.pos);
  const cz = dot(d, cam.forward);
  if (cz < 0.4) return null;
  const cx = dot(d, cam.right);
  const cy = dot(d, cam.up);
  const s = cam.focal / cz;
  return {
    sx: cam.w / 2 + cx * s,
    sy: cam.h / 2 - cy * s,
    depth: cz,
    scale: s,
  };
}

// Screen size of a world length at a given depth (for circles, bars, text).
export function worldScale(cam, depth) {
  return cam.focal / Math.max(depth, 0.4);
}

// Ray from a screen point down to the pitch plane (y = 0). Used so a
// mouse click can aim a shot at the exact patch of grass clicked.
export function screenToGround(cam, sx, sy) {
  const ndcX = (sx - cam.w / 2) / cam.focal;
  const ndcY = (cam.h / 2 - sy) / cam.focal;
  const dir = normalize({
    x: cam.right.x * ndcX + cam.up.x * ndcY + cam.forward.x,
    y: cam.right.y * ndcX + cam.up.y * ndcY + cam.forward.y,
    z: cam.right.z * ndcX + cam.up.z * ndcY + cam.forward.z,
  });
  if (Math.abs(dir.y) < 0.0001) return null;
  const t = -cam.pos.y / dir.y;
  if (t < 0) return null;
  return { x: cam.pos.x + dir.x * t, z: cam.pos.z + dir.z * t };
}
