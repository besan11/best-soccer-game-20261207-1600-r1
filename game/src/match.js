// Striker Valley — the match: state machine (title → kick-off → play →
// goal → kick-off … → full time), the clock, scoring, restarts, the
// human's pass/shoot/tackle, and the AI's decisions turned into motion.

import { MATCH, PITCH, TEAMS, PLAYER_TUNING, clamp } from './config.js';
import { makeBall, resetBall, kick, stepBall } from './ball.js';
import {
  makeTeam,
  resetPositions,
  movePlayer,
  stepAI,
  pickPassTarget,
  nearestPlayer,
  carrierOf,
  resolvePossession,
  keeperSpot,
} from './players.js';
import { screenToGround } from './vec3.js';
import { moveVector, consumeClick } from './input.js';
import {
  playKick,
  playPass,
  playWhistle,
  playCheer,
  playOooh,
} from './audio.js';

const HALF_L = PITCH.length / 2;
const HALF_W = PITCH.width / 2;

export function makeMatch() {
  return {
    state: 'title', // title | kickoff | play | goal | fulltime
    score: [0, 0],
    clock: MATCH.durationSec,
    phaseLabel: 'KICK-OFF',
    goals: [], // { team, minute }
    timer: 0, // counts down inside kickoff / goal states
    kickoffTeam: 0,
    controlled: null,
    switchTimer: 0,
    chargePower: 0,
    charging: false,
    prevSpace: false,
    camToggleCd: 0,
    cameraMode: 'chase', // chase | broadcast
    pauseCd: 0,
    muteCd: 0,
    paused: false,
    crowdExcite: 0,
    shake: 0, // screen shake (0..1), set on a goal, decays each frame
    particles: [],
    banner: null,
    bannerSub: null,
    lastEvent: null, // 'goal' | 'throw-in' | 'goal-kick' | 'corner' | null
  };
}

export function makeWorld() {
  const ball = makeBall();
  const teams = [makeTeam(0), makeTeam(1)];
  const match = makeMatch();
  resetPositions(teams, ball);
  return { teams, ball, match };
}

export function startMatch(world) {
  const { teams, ball, match } = world;
  match.score = [0, 0];
  match.clock = MATCH.durationSec;
  match.goals = [];
  match.kickoffTeam = 0;
  match.particles.length = 0;
  match.crowdExcite = 0;
  resetPositions(teams, ball);
  resetBall(ball);
  match.state = 'kickoff';
  match.timer = MATCH.kickoffPauseSec;
  match.phaseLabel = 'KICK-OFF';
  match.banner = 'KICK OFF';
  match.bannerSub = 'Valley Foxes to start — good luck!';
  match.controlled = teams[0].players[4];
}

function minuteOf(match) {
  return 1 + Math.floor((MATCH.durationSec - match.clock) / 60);
}

function spawnConfetti(match, goalX, colorA, colorB) {
  for (let i = 0; i < 130; i++) {
    match.particles.push({
      x: goalX + (Math.random() - 0.5) * 8,
      y: 6 + Math.random() * 7,
      z: (Math.random() - 0.5) * 14,
      vx: (Math.random() - 0.5) * 2,
      vy: -(1 + Math.random() * 2),
      vz: (Math.random() - 0.5) * 2,
      size: 0.28 + Math.random() * 0.3,
      rot: Math.random() * Math.PI,
      color: Math.random() < 0.5 ? colorA : colorB,
      life: 2.6,
      maxLife: 2.6,
    });
  }
}

function stepParticles(match, dt) {
  for (const pt of match.particles) {
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.z += pt.vz * dt;
    pt.vy -= 1.2 * dt;
    pt.rot += dt * 3;
    pt.life -= dt;
    if (pt.y < 0.05) {
      pt.y = 0.05;
      pt.vy = 0;
    }
  }
  match.particles = match.particles.filter((pt) => pt.life > 0);
}

// Pick who the human controls: the carrier when we have the ball, else
// the outfielder nearest the ball. The keeper is never user-controlled.
function chooseControlled(world) {
  const { teams, ball, match } = world;
  const home = teams[0];
  const carrier = carrierOf(teams);
  if (carrier && carrier.team === 0) return carrier;
  let best = null;
  let bestD = Infinity;
  for (const p of home.players) {
    if (p.role === 'keeper') continue;
    const d = Math.hypot(p.x - ball.x, p.z - ball.z);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best || home.players[4];
}

function humanShoot(world, dirX, dirZ, power) {
  const { ball, match } = world;
  const carrier = carrierOf(world.teams);
  if (!carrier || carrier.team !== 0 || carrier.shootCd > 0) return;
  const goalX = HALF_L;
  let ax = dirX;
  let az = dirZ;
  // Blend the aim toward the goal mouth so shots stay dangerous.
  const toGoal = Math.hypot(goalX - carrier.x, -carrier.z);
  if (toGoal > 0.01) {
    ax = ax * 0.45 + ((goalX - carrier.x) / toGoal) * 0.55;
    az = az * 0.45 + ((0 - carrier.z) / toGoal) * 0.55;
  }
  const len = Math.hypot(ax, az) || 1;
  const speed = 13 + power * 17;
  kick(ball, (ax / len) * speed, 2.5 + power * 7, (az / len) * speed, 0);
  ball.spin = (Math.random() - 0.5) * 3;
  carrier.hasBall = false;
  carrier.shootCd = PLAYER_TUNING.shootCooldownSec;
  match.chargePower = 0;
  match.charging = false;
  playKick(world.audio, power);
}

function humanPass(world) {
  const { teams, ball, match } = world;
  const carrier = carrierOf(teams);
  if (!carrier || carrier.team !== 0 || carrier.passCd > 0) return;
  const target = pickPassTarget(teams, carrier, carrier.faceX, carrier.faceZ);
  if (!target) return;
  const dx = target.x - carrier.x;
  const dz = target.z - carrier.z;
  const d = Math.hypot(dx, dz);
  const lead = 0.35; // pass ahead of the runner
  const tx = target.x + target.vx * lead;
  const tz = target.z + target.vz * lead;
  const speed = clamp(9 + d * 0.55, 10, 24);
  kick(ball, ((tx - carrier.x) / d) * speed, 0.5, ((tz - carrier.z) / d) * speed, 0);
  carrier.hasBall = false;
  carrier.passCd = PLAYER_TUNING.passCooldownSec;
  match.controlled = target; // switch to the receiver
  playPass(world.audio);
}

// A tackle attempt: a defender lunging at the carrier. Human (X while
// defending) or AI presser — same odds, so it stays fair.
function tryTackle(world, tackler) {
  const carrier = carrierOf(world.teams);
  if (!carrier || carrier.team === tackler.team) return;
  if (tackler.tackleCd > 0) return;
  tackler.tackleCd = PLAYER_TUNING.tackleCooldownSec;
  const d = Math.hypot(tackler.x - carrier.x, tackler.z - carrier.z);
  if (d < PLAYER_TUNING.tackleRange && Math.random() < 0.55) {
    carrier.hasBall = false;
    tackler.hasBall = true;
    world.ball.lastTouchTeam = tackler.team;
    world.ball.vx = tackler.vx;
    world.ball.vz = tackler.vz;
  }
}

function aiShoot(world, p) {
  const { ball, match } = world;
  const goalX = TEAMS[p.team].attackDir * HALF_L;
  const gx = goalX;
  const aimZ = (Math.random() - 0.5) * 5; // pick a spot inside the goal
  const dx = gx - p.x;
  const dz = aimZ - p.z;
  const d = Math.hypot(dx, dz) || 1;
  const power = clamp(0.55 + (1 - d / 26) * 0.4, 0.4, 1);
  const speed = 13 + power * 16;
  kick(ball, (dx / d) * speed, 2 + power * 6, (dz / d) * speed, p.team);
  p.hasBall = false;
  p.shootCd = PLAYER_TUNING.shootCooldownSec;
  match.lastEvent = 'ai-shot';
  playKick(world.audio, power);
}

function aiPass(world, p) {
  const { teams, ball } = world;
  const target = pickPassTarget(teams, p, p.faceX, p.faceZ);
  if (!target) return;
  const dx = target.x - p.x;
  const dz = target.z - p.z;
  const d = Math.hypot(dx, dz) || 1;
  const speed = clamp(9 + d * 0.55, 10, 24);
  kick(ball, (dx / d) * speed, 0.5, (dz / d) * speed, p.team);
  p.hasBall = false;
  p.passCd = PLAYER_TUNING.passCooldownSec;
  playPass(world.audio);
}

// Restart after the ball leaves play: throw-in, goal kick or corner.
// The team awarded it gets the ball at the feet of its nearest player.
function restartAfterOut(world, kind) {
  const { teams, ball, match } = world;
  const attacking = ball.lastTouchTeam;
  let team;
  let x;
  let z;
  if (kind === 'out-side') {
    team = 1 - Math.max(0, attacking);
    x = clamp(ball.x, -HALF_L + 2, HALF_L - 2);
    z = Math.sign(ball.z) * (HALF_W - 0.6);
    match.lastEvent = 'throw-in';
  } else if (kind === 'out-behind') {
    // Which goal did it pass? end +1 = the Rovers goal (Foxes attack),
    // end -1 = the Foxes goal. Last touch by the attacker = goal kick
    // for the defenders; last touch by a defender = corner.
    const end = Math.sign(ball.x) || 1;
    const attacker = end === 1 ? 0 : 1;
    if (attacking === attacker) {
      team = 1 - attacker;
      x = end * (HALF_L - 7);
      z = 0;
      match.lastEvent = 'goal-kick';
    } else {
      team = attacker;
      x = end * (HALF_L - 0.8);
      z = Math.sign(ball.z || 1) * (HALF_W - 0.8);
      match.lastEvent = 'corner';
    }
  }
  const taker = nearestPlayer(teams, x, z, team).player;
  resetBall(ball, x, z);
  for (const t of teams) for (const q of t.players) q.hasBall = false;
  if (taker) {
    taker.x = x - TEAMS[team].attackDir * 1.5;
    taker.z = z;
    taker.hasBall = true;
    ball.lastTouchTeam = team;
  }
}

function doKickoff(world, team) {
  const { teams, ball, match } = world;
  match.kickoffTeam = team;
  resetPositions(teams, ball);
  resetBall(ball);
  match.state = 'kickoff';
  match.timer = MATCH.kickoffPauseSec;
  match.banner = 'KICK OFF';
  match.bannerSub =
    team === 0 ? 'Valley Foxes restart the match' : 'Harbour Rovers restart the match';
}

// One fixed update step. `input` is the shared input state, `audio` the
// synth, `lens` the camera lens (for mouse aiming).
export function updateMatch(world, input, audio, lens, dt) {
  const { teams, ball, match } = world;
  world.audio = audio;
  match.camToggleCd = Math.max(0, match.camToggleCd - dt);
  match.pauseCd = Math.max(0, match.pauseCd - dt);
  match.muteCd = Math.max(0, match.muteCd - dt);
  stepParticles(match, dt);
  match.crowdExcite = Math.max(0, match.crowdExcite - dt * 0.22);
  match.shake = Math.max(0, match.shake - dt * 1.4);

  // Global keys: pause + mute work in every state.
  if (input.keys.has('p') && match.pauseCd <= 0 && match.state !== 'title') {
    match.paused = !match.paused;
    match.pauseCd = 0.25;
  }
  if (input.keys.has('m') && match.muteCd <= 0) {
    audio.muted = !audio.muted;
    match.muteCd = 0.25;
  }
  if (match.paused) return;

  if (match.state === 'title') {
    // Idle sway: the title screen shows the broadcast view with the
    // teams lined up; ENTER or a click on KICK OFF starts the match.
    const click = consumeClick(input);
    if (input.keys.has('Enter') || (click && click.y > lens.h * 0.45 && click.y < lens.h * 0.62)) {
      startMatch(world);
      playWhistle(audio, 1);
    }
    return;
  }

  if (match.state === 'fulltime') {
    if (input.keys.has('Enter')) startMatch(world);
    return;
  }

  if (match.state === 'kickoff') {
    match.timer -= dt;
    if (match.timer <= 0) {
      match.state = 'play';
      match.banner = null;
      match.phaseLabel = match.clock > 60 ? '1ST HALF' : '2ND HALF';
    }
    return;
  }

  if (match.state === 'goal') {
    match.timer -= dt;
    // The ball settles in the net while the crowd goes wild.
    stepBall(ball, dt);
    if (match.timer <= 0) doKickoff(world, 1 - match.goals[match.goals.length - 1].team);
    return;
  }

  // ---- state: play ----
  match.clock -= dt;
  if (match.clock <= 0) {
    match.clock = 0;
    match.state = 'fulltime';
    match.phaseLabel = 'FULL TIME';
    match.banner = null;
    playWhistle(audio, 3);
    spawnConfetti(match, 0, '#f97316', '#facc15');
    return;
  }
  match.phaseLabel = match.clock > 60 ? '1ST HALF' : '2ND HALF';

  // Camera toggle (edge-triggered by cooldown).
  if (input.keys.has('c') && match.camToggleCd <= 0) {
    match.camToggleCd = 0.3;
    match.cameraMode = match.cameraMode === 'chase' ? 'broadcast' : 'chase';
  }

  // Controlled-player switching.
  match.switchTimer -= dt;
  if (match.switchTimer <= 0) {
    match.switchTimer = 0.2;
    match.controlled = chooseControlled(world);
  }
  const controlled = match.controlled;

  // --- Human control ---
  if (controlled) {
    const mv = moveVector(input);
    const wantSprint = input.keys.has('Shift');
    movePlayer(
      controlled,
      controlled.x + mv.x * 10,
      controlled.z + mv.z * 10,
      dt,
      wantSprint,
    );
    const carrier = carrierOf(teams);
    const weHaveIt = carrier && carrier.team === 0;
    // X: pass when we have it, tackle when we don't.
    if (input.keys.has('x')) {
      if (weHaveIt && carrier === controlled) humanPass(world);
      else tryTackle(world, controlled);
    }
    // SPACE: hold to charge a shot, release to shoot.
    const space = input.keys.has(' ');
    if (space && weHaveIt && carrier === controlled) {
      match.charging = true;
      match.chargePower = Math.min(1, match.chargePower + dt / 0.7);
    } else if (match.charging && !space) {
      humanShoot(world, controlled.faceX, controlled.faceZ, Math.max(0.25, match.chargePower));
    } else if (!space) {
      match.charging = false;
      match.chargePower = 0;
    }
    match.prevSpace = space;
    // Mouse click: shoot at the patch of grass clicked.
    const click = consumeClick(input);
    if (click && weHaveIt && carrier === controlled) {
      const g = screenToGround(lens, click.x, click.y);
      if (g) {
        const dx = g.x - controlled.x;
        const dz = g.z - controlled.z;
        const d = Math.hypot(dx, dz) || 1;
        humanShoot(world, dx / d, dz / d, 0.55);
      }
    }
  }

  // --- AI for everyone else ---
  for (const team of teams) {
    for (const p of team.players) {
      if (p === controlled) continue;
      stepAI(p, teams, ball, dt);
      if (p.role === 'keeper') {
        const spot = keeperSpot(p.team, ball.z);
        const dive =
          p.aiDecision === 'dive' && Math.abs(ball.x) > HALF_L - 26;
        movePlayer(p, dive ? p.aiTarget.x : spot.x, dive ? p.aiTarget.z : spot.z, dt, dive);
        continue;
      }
      if (p.aiDecision === 'shoot' && p.hasBall) aiShoot(world, p);
      else if (p.aiDecision === 'pass' && p.hasBall) aiPass(world, p);
      else if (p.aiDecision === 'press' || p.aiDecision === 'dribble') {
        movePlayer(p, p.aiTarget.x, p.aiTarget.z, dt, true);
        if (p.aiDecision === 'press') tryTackle(world, p);
      } else {
        movePlayer(p, p.aiTarget.x, p.aiTarget.z, dt, false);
      }
    }
  }

  // --- Ball: possession, physics, verdicts ---
  resolvePossession(teams, ball);
  const verdict = stepBall(ball, dt);
  if (verdict === 'goal-home' || verdict === 'goal-away') {
    const scorer = verdict === 'goal-home' ? 0 : 1;
    match.score[scorer] += 1;
    match.goals.push({ team: scorer, minute: minuteOf(match) });
    match.state = 'goal';
    match.timer = MATCH.goalCelebrateSec;
    match.crowdExcite = 1;
    match.shake = 1; // the frame shudders as the crowd erupts
    match.banner = 'GOAL!';
    match.bannerSub =
      scorer === 0 ? 'Valley Foxes find the net!' : 'Harbour Rovers strike back!';
    match.lastEvent = 'goal';
    spawnConfetti(match, TEAMS[scorer].attackDir * HALF_L, '#f97316', '#facc15');
    playCheer(audio);
    playWhistle(audio, 2);
  } else if (verdict === 'out-side' || verdict === 'out-behind') {
    if (verdict === 'out-behind' && Math.abs(ball.z) < PITCH.goalWidth / 2) {
      playOooh(audio); // inches wide — the crowd felt that one
    }
    restartAfterOut(world, verdict);
  }
}
