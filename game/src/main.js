// Striker Valley — entry point: canvas setup, the fixed-step game loop,
// camera selection, HUD layering, and the ?shot= staging used for the
// dossier screenshots. Play the live game with no query string.

import { CAMERA_TUNING, TEAMS } from './config.js';
import { makeCamera, lookAt, updateBasis } from './vec3.js';
import { createRenderer, renderFrame } from './render.js';
import { makeWorld, updateMatch } from './match.js';
import { makeInput, attachInput } from './input.js';
import { makeAudio, unlockAudio } from './audio.js';
import { makeCameraState, chasePose, broadcastPose, updateCamera, applyToLens } from './camera.js';
import {
  drawScoreboard,
  drawHints,
  drawBanner,
  drawTitle,
  drawFullTime,
} from './hud.js';
import { STAGES } from './shots.js';

const canvas = document.getElementById('game');
const statusEl = document.getElementById('status');
const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seedParam = Number(params.get('seed') || '7');

const renderer = createRenderer(canvas);
const lens = makeCamera(CAMERA_TUNING.fovDeg, canvas.width, canvas.height);
const camState = makeCameraState();
const world = makeWorld();
const input = makeInput();
const audio = makeAudio();
attachInput(input, canvas);

// Seeded Math.random for staged shots so confetti and crowd jumps match
// every capture. Live play keeps the default entropy.
if (shotName) {
  let s = seedParam >>> 0;
  Math.random = () => {
    s |= 0;
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function resize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.resize(w, h);
  lens.w = w;
  lens.h = h;
  lens.focal = (h * 0.5) / Math.tan(((CAMERA_TUNING.fovDeg * Math.PI) / 180) / 2);
}
window.addEventListener('resize', resize);
resize();

let time = 0;

function pickPose(dt) {
  const { match, ball } = world;
  if (match.cameraMode === 'chase' && match.controlled) {
    return chasePose(match.controlled, ball, TEAMS[0].attackDir);
  }
  return broadcastPose();
}

function drawWorld() {
  applyToLens(camState, lens);
  // Goal screen shake: jitter the lens while the celebration runs.
  const shake = world.match.shake;
  if (shake > 0.01) {
    lens.pos.x += (Math.random() - 0.5) * 0.7 * shake;
    lens.pos.y += (Math.random() - 0.5) * 0.5 * shake;
    lens.pos.z += (Math.random() - 0.5) * 0.7 * shake;
    updateBasis(lens);
  }
  renderFrame(renderer, {
    lens,
    teams: world.teams,
    ball: world.ball,
    particles: world.match.particles,
    crowdExcite: world.match.crowdExcite,
    time,
    controlled: world.match.controlled,
  });
  const ctx = renderer.ctx;
  const { w, h } = renderer;
  const match = world.match;
  if (match.state !== 'title') {
    drawScoreboard(ctx, w, match);
    drawHints(ctx, w, h, match, match.controlled, match.chargePower);
  }
  if (match.state === 'title') {
    drawTitle(ctx, w, h);
  } else if (match.state === 'kickoff' && match.banner) {
    drawBanner(ctx, w, h, match.banner, match.bannerSub, '#facc15');
  } else if (match.state === 'goal' && match.banner) {
    drawBanner(ctx, w, h, match.banner, match.bannerSub, '#facc15');
  } else if (match.state === 'fulltime') {
    drawFullTime(ctx, w, h, match);
  } else if (match.paused) {
    drawBanner(ctx, w, h, 'PAUSED', 'Press P to resume', '#ffffff');
  }
  if (statusEl) {
    statusEl.textContent =
      match.state === 'title'
        ? 'Striker Valley. Press Enter to kick off.'
        : `${TEAMS[0].short} ${match.score[0]} - ${match.score[1]} ${TEAMS[1].short}.`;
  }
}

function step(dt) {
  time += dt;
  updateMatch(world, input, audio, lens, dt);
  updateCamera(camState, pickPose(dt), dt);
  drawWorld();
}

// Staged screenshot mode: set the scene, settle the camera in a few
// fixed steps, render once, and freeze — the capture is deterministic.
if (shotName && STAGES[shotName]) {
  STAGES[shotName](world);
  // Settle the camera on its pose without any match time passing.
  const pose = pickPose(0.016);
  camState.pos = pose.pos;
  camState.target = pose.target;
  time = shotName === 'goal' ? 0.4 : 1.7;
  drawWorld();
  document.title = `Striker Valley — ${shotName}`;
} else {
  // Live game: fixed-step updates, render every animation frame.
  let last = performance.now();
  let acc = 0;
  const STEP = 1 / 60;
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    acc += dt;
    while (acc >= STEP) {
      step(STEP);
      acc -= STEP;
    }
    requestAnimationFrame(frame);
  }
  // First interaction unlocks audio (browser autoplay policy).
  window.addEventListener('keydown', () => unlockAudio(audio), { once: true });
  window.addEventListener('mousedown', () => unlockAudio(audio), { once: true });
  requestAnimationFrame(frame);
}
