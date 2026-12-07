// Striker Valley — cameras: the 3D chase camera that rides behind the
// controlled player, and the high broadcast camera that shows the whole
// pitch for the cover shot and the title screen.

import { CAMERA_TUNING, PITCH, clamp, lerp } from './config.js';
import { v3, lookAt } from './vec3.js';

export const CAMERA_MODES = { CHASE: 'chase', BROADCAST: 'broadcast' };

export function makeCameraState() {
  return {
    mode: CAMERA_MODES.BROADCAST,
    // Smoothed camera position/target: the chase cam glides, never snaps.
    pos: v3(...CAMERA_TUNING.broadcastPos),
    target: v3(...CAMERA_TUNING.broadcastTarget),
  };
}

// Chase cam: behind the controlled player, above them, looking ahead
// toward the ball and the goal they attack. The look point blends the
// ball and the player's run direction so the frame stays readable.
export function chasePose(player, ball, attackDir) {
  const cx = player.x - attackDir * CAMERA_TUNING.chaseDistance * 0.9 - player.faceX * 2;
  const cz = player.z - player.faceZ * 4;
  const pos = v3(
    clamp(cx, -PITCH.length / 2 - 14, PITCH.length / 2 + 14),
    CAMERA_TUNING.chaseHeight,
    clamp(cz, -PITCH.width / 2 - 12, PITCH.width / 2 + 12),
  );
  const lookX = lerp(player.x + player.faceX * CAMERA_TUNING.chaseLookAhead, ball.x, 0.55);
  const lookZ = lerp(player.z + player.faceZ * CAMERA_TUNING.chaseLookAhead, ball.z, 0.55);
  return { pos, target: v3(lookX, 0.8, lookZ) };
}

export function broadcastPose() {
  return {
    pos: v3(...CAMERA_TUNING.broadcastPos),
    target: v3(...CAMERA_TUNING.broadcastTarget),
  };
}

// Ease the smoothed camera toward its pose each frame.
export function updateCamera(state, pose, dt) {
  const k = 1 - Math.exp(-CAMERA_TUNING.smooth * dt);
  state.pos.x = lerp(state.pos.x, pose.pos.x, k);
  state.pos.y = lerp(state.pos.y, pose.pos.y, k);
  state.pos.z = lerp(state.pos.z, pose.pos.z, k);
  state.target.x = lerp(state.target.x, pose.target.x, k);
  state.target.y = lerp(state.target.y, pose.target.y, k);
  state.target.z = lerp(state.target.z, pose.target.z, k);
}

export function applyToLens(state, lens) {
  // Copy, never alias: drawWorld may jitter the lens (screen shake)
  // without moving the smoothed camera state.
  lens.pos.x = state.pos.x;
  lens.pos.y = state.pos.y;
  lens.pos.z = state.pos.z;
  lens.target.x = state.target.x;
  lens.target.y = state.target.y;
  lens.target.z = state.target.z;
  lookAt(lens, lens.pos, lens.target);
}
