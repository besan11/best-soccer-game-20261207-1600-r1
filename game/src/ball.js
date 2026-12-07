// Striker Valley — the ball: position, velocity, spin, bounce and the
// goal/out-of-bounds verdicts. The ball never decides anything on its own;
// match.js asks it what happened after each step.

import { BALL_TUNING, PITCH, clamp } from './config.js';

const HALF_L = PITCH.length / 2;
const HALF_W = PITCH.width / 2;

export function makeBall() {
  return {
    x: 0,
    y: BALL_TUNING.radius,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    spin: 0, // sideways curve, applied while airborne
    lastTouchTeam: -1,
    trail: [], // recent ground positions, for the motion streak
    rolling: 0, // distance rolled, drives the panel dots
  };
}

export function resetBall(ball, x = 0, z = 0, y = BALL_TUNING.radius) {
  ball.x = x;
  ball.y = y;
  ball.z = z;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  ball.spin = 0;
  ball.trail.length = 0;
}

export function kick(ball, vx, vy, vz, team) {
  ball.vx = vx;
  ball.vy = vy;
  ball.vz = vz;
  ball.lastTouchTeam = team;
  const speed = Math.hypot(vx, vz);
  if (speed > BALL_TUNING.maxSpeed) {
    const k = BALL_TUNING.maxSpeed / speed;
    ball.vx *= k;
    ball.vz *= k;
  }
}

export function speedOf(ball) {
  return Math.hypot(ball.vx, ball.vz);
}

// One physics step. Returns 'goal-home' | 'goal-away' | 'out-side' |
// 'out-behind' | null. Goals belong to the team that SCORED: a ball
// crossing the +x line was scored by the team attacking +x (team 0).
export function stepBall(ball, dt) {
  ball.x += ball.vx * dt;
  ball.z += ball.vz * dt;
  ball.y += ball.vy * dt;
  if (ball.y > BALL_TUNING.radius) {
    ball.vy -= BALL_TUNING.gravity * dt;
    ball.vx -= ball.vx * BALL_TUNING.airDrag * dt;
    ball.vz -= ball.vz * BALL_TUNING.airDrag * dt;
    // Spin bends a rising shot sideways.
    ball.vx += ball.spin * dt;
    ball.vz += ball.spin * 0.4 * dt;
  } else {
    ball.y = BALL_TUNING.radius;
    if (ball.vy < -1) ball.vy = -ball.vy * BALL_TUNING.bounce;
    else ball.vy = 0;
    const sp = speedOf(ball);
    if (sp > 0.01) {
      const dec = BALL_TUNING.friction * dt;
      const k = Math.max(0, (sp - dec) / sp);
      ball.vx *= k;
      ball.vz *= k;
    }
    ball.rolling += sp * dt;
  }
  // Trail for the motion streak (renderer keeps the last few).
  ball.trail.push({ x: ball.x, y: ball.y, z: ball.z });
  if (ball.trail.length > 7) ball.trail.shift();

  const hw = PITCH.goalWidth / 2;
  // Crossed a goal line?
  if (Math.abs(ball.x) > HALF_L) {
    if (Math.abs(ball.z) < hw && ball.y < PITCH.goalHeight) {
      return ball.x > 0 ? 'goal-home' : 'goal-away';
    }
    return 'out-behind';
  }
  if (Math.abs(ball.z) > HALF_W) return 'out-side';
  return null;
}

export function clampBallInPlay(ball) {
  ball.x = clamp(ball.x, -HALF_L - 1, HALF_L + 1);
  ball.z = clamp(ball.z, -HALF_W - 1, HALF_W + 1);
}
