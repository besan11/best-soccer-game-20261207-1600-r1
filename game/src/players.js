// Striker Valley — players: the entity, the human controller's moves,
// and the AI that runs every other shirt (support runs, pressing, marking,
// keeper dives, shooting and passing decisions).

import {
  PITCH,
  PLAYER_TUNING,
  BALL_TUNING,
  TEAMS,
  clamp,
  dist2d,
} from './config.js';

const HALF_L = PITCH.length / 2;
const HALF_W = PITCH.width / 2;

// Formation spots (fractions of the pitch) for a 5-a-side team.
// role 0 = keeper, the rest outfield. Spots are given for attackDir +1
// (attacking +x) and mirrored for the other team.
const FORMATION = [
  { role: 'keeper', x: -0.46, z: 0 },
  { role: 'defender', x: -0.28, z: -0.16 },
  { role: 'defender', x: -0.28, z: 0.16 },
  { role: 'mid', x: -0.05, z: -0.1 },
  { role: 'forward', x: 0.18, z: 0.08 },
];

export function makeTeam(teamId) {
  const team = TEAMS[teamId];
  const players = FORMATION.map((f, i) => ({
    id: `${teamId}-${i}`,
    team: teamId,
    role: f.role,
    number: teamId === 0 ? [1, 4, 5, 8, 9][i] : [1, 2, 3, 6, 10][i],
    x: 0,
    z: 0,
    y: 0,
    vx: 0,
    vz: 0,
    faceX: team.attackDir,
    faceZ: 0,
    speed: 0,
    stamina: PLAYER_TUNING.staminaMax,
    sprinting: false,
    tackleCd: 0,
    shootCd: 0,
    passCd: 0,
    aiTimer: 0,
    aiTarget: { x: 0, z: 0 },
    aiDecision: 'hold',
    hasBall: false,
    runPhase: Math.random() * Math.PI * 2,
  }));
  return { id: teamId, name: team.name, short: team.short, players };
}

export function formationSpot(teamId, index, ballX, ballZ) {
  const f = FORMATION[index];
  const dir = TEAMS[teamId].attackDir;
  // Spots shift toward the ball: the team shape follows play.
  const shiftX = clamp(ballX * 0.22, -9, 9);
  const shiftZ = clamp(ballZ * 0.18, -6, 6);
  return {
    x: dir * f.x * PITCH.length + shiftX * (f.role === 'keeper' ? 0.15 : 1),
    z: f.z * PITCH.width + shiftZ * (f.role === 'keeper' ? 0.4 : 1),
  };
}

export function resetPositions(teams, ball) {
  for (const team of teams) {
    team.players.forEach((p, i) => {
      const s = formationSpot(team.id, i, 0, 0);
      // Kickoff shape: the forward stands by the ball, the rest behind.
      p.x = p.role === 'forward' ? -TEAMS[team.id].attackDir * 1.2 : s.x;
      p.z = p.role === 'forward' ? 0.8 : s.z;
      p.vx = 0;
      p.vz = 0;
      p.faceX = TEAMS[team.id].attackDir;
      p.faceZ = 0;
      p.stamina = PLAYER_TUNING.staminaMax;
      p.hasBall = false;
    });
  }
  ball.x = 0;
  ball.z = 0;
}

// Move one player toward a target at up to maxSpeed, with acceleration
// and a stamina cost when sprinting. Returns nothing; mutates the player.
export function movePlayer(p, tx, tz, dt, wantSprint) {
  const dx = tx - p.x;
  const dz = tz - p.z;
  const d = Math.hypot(dx, dz);
  const canSprint = wantSprint && p.stamina > PLAYER_TUNING.staminaSprintFloor;
  const top = canSprint ? PLAYER_TUNING.sprintSpeed : PLAYER_TUNING.walkSpeed;
  p.sprinting = canSprint && d > 0.4;
  if (p.sprinting) p.stamina = Math.max(0, p.stamina - PLAYER_TUNING.staminaDrain * dt);
  else p.stamina = Math.min(PLAYER_TUNING.staminaMax, p.stamina + PLAYER_TUNING.staminaRegen * dt);
  if (d > 0.05) {
    const want = Math.min(top, (d / dt) * 0.9);
    const ax = (dx / d) * PLAYER_TUNING.accel;
    const az = (dz / d) * PLAYER_TUNING.accel;
    p.vx += ax * dt;
    p.vz += az * dt;
    const sp = Math.hypot(p.vx, p.vz);
    if (sp > top) {
      p.vx = (p.vx / sp) * top;
      p.vz = (p.vz / sp) * top;
    }
    if (sp > 0.5) {
      p.faceX = p.vx / sp;
      p.faceZ = p.vz / sp;
    }
  } else {
    p.vx *= Math.max(0, 1 - 8 * dt);
    p.vz *= Math.max(0, 1 - 8 * dt);
  }
  p.x += p.vx * dt;
  p.z += p.vz * dt;
  p.x = clamp(p.x, -HALF_L - 3, HALF_L + 3);
  p.z = clamp(p.z, -HALF_W - 3, HALF_W + 3);
  p.speed = Math.hypot(p.vx, p.vz);
  p.runPhase += p.speed * dt * 1.6;
  p.tackleCd = Math.max(0, p.tackleCd - dt);
  p.shootCd = Math.max(0, p.shootCd - dt);
  p.passCd = Math.max(0, p.passCd - dt);
}

// The keeper's line: stays on the goal line, shuffling with the ball.
export function keeperSpot(teamId, ballZ) {
  const gx = -TEAMS[teamId].attackDir * (HALF_L - 1.2);
  return { x: gx, z: clamp(ballZ * 0.55, -4.5, 4.5) };
}

// Best pass target: the teammate furthest upfield in the given direction
// who is not tightly marked. Returns the player or null.
export function pickPassTarget(teams, passer, dirX, dirZ) {
  const mates = teams[passer.team].players.filter((m) => m !== passer && m.role !== 'keeper');
  let best = null;
  let bestScore = -Infinity;
  for (const m of mates) {
    const dx = m.x - passer.x;
    const dz = m.z - passer.z;
    const d = Math.hypot(dx, dz);
    if (d < 2.5) continue;
    const along = (dx * dirX + dz * dirZ) / (d || 1);
    if (along < -0.2) continue; // never pass backwards into trouble
    const forward = m.x * TEAMS[passer.team].attackDir;
    const pressure = nearestOpponentDistance(teams, m);
    const score = along * 2 + forward * 0.06 + Math.min(pressure, 6) * 0.25 - d * 0.03;
    if (score > bestScore) {
      bestScore = score;
      best = m;
    }
  }
  return best;
}

export function nearestOpponentDistance(teams, p) {
  let best = Infinity;
  for (const t of teams) {
    if (t.id === p.team) continue;
    for (const o of t.players) {
      best = Math.min(best, dist2d(p.x, p.z, o.x, o.z));
    }
  }
  return best;
}

export function nearestPlayer(teams, x, z, teamId = -1) {
  let best = null;
  let bestD = Infinity;
  for (const t of teams) {
    if (teamId >= 0 && t.id !== teamId) continue;
    for (const p of t.players) {
      const d = dist2d(p.x, p.z, x, z);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
  }
  return { player: best, dist: bestD };
}

// One AI tick for a single outfield player. The AI re-decides every
// PLAYER_TUNING.aiReactionSec and then chases its target.
export function stepAI(p, teams, ball, dt) {
  p.aiTimer -= dt;
  if (p.aiTimer > 0) return;
  p.aiTimer = PLAYER_TUNING.aiReactionSec;
  const myTeam = teams[p.team];
  const foe = teams[1 - p.team];
  const goalX = TEAMS[p.team].attackDir * HALF_L;
  const hasBall = ball.lastTouchTeam === p.team && p.hasBall;
  const ballFree = ball.lastTouchTeam < 0 || !carrierOf(teams);
  const dBall = dist2d(p.x, p.z, ball.x, ball.z);

  if (p.role === 'keeper') {
    const spot = keeperSpot(p.team, ball.z);
    // Dive: if a fast ball is heading at our goal, burst toward its line.
    const threat =
      ball.vx * TEAMS[p.team].attackDir < -14 && Math.abs(ball.z) < 6 && Math.abs(ball.x) > HALF_L - 26;
    p.aiTarget = threat
      ? { x: p.x + TEAMS[p.team].attackDir * 2, z: clamp(ball.z, -5, 5) }
      : spot;
    p.aiDecision = threat ? 'dive' : 'hold';
    return;
  }

  if (hasBall) {
    // Carrier: drive at the goal, shoot in range, pass when pressed.
    const dGoal = Math.abs(goalX - p.x);
    const pressure = nearestOpponentDistance(teams, p);
    if (dGoal < 19 && p.shootCd <= 0 && Math.abs(ball.z) < 16) {
      p.aiDecision = 'shoot';
    } else if (pressure < 2.2 && p.passCd <= 0) {
      p.aiDecision = 'pass';
    } else {
      p.aiDecision = 'dribble';
      // Bend the run away from the nearest presser.
      const presser = nearestPlayer(teams, p.x, p.z, 1 - p.team).player;
      const away = presser ? Math.sign(p.z - presser.z || 1) : 0;
      p.aiTarget = { x: goalX, z: clamp(p.z + away * 6, -HALF_W + 4, HALF_W - 4) };
    }
    return;
  }

  if (ballFree || ball.lastTouchTeam !== p.team) {
    // Defending or chasing a loose ball: the two nearest press, the
    // rest fall goalside of their mark.
    const mates = myTeam.players.filter((m) => m.role !== 'keeper');
    const sorted = [...mates].sort(
      (a, b) => dist2d(a.x, a.z, ball.x, ball.z) - dist2d(b.x, b.z, ball.x, ball.z),
    );
    const rank = sorted.indexOf(p);
    if (rank === 0 || (rank === 1 && dBall < 14)) {
      p.aiDecision = 'press';
      p.aiTarget = { x: ball.x, z: ball.z };
    } else {
      p.aiDecision = 'mark';
      const spot = formationSpot(p.team, myTeam.players.indexOf(p), ball.x, ball.z);
      p.aiTarget = { x: spot.x - TEAMS[p.team].attackDir * 3, z: spot.z };
    }
    return;
  }

  // Our team has the ball elsewhere: make a supporting run upfield.
  p.aiDecision = 'support';
  const spot = formationSpot(p.team, myTeam.players.indexOf(p), ball.x, ball.z);
  p.aiTarget = {
    x: spot.x + TEAMS[p.team].attackDir * 6,
    z: clamp(spot.z + (p.number % 2 === 0 ? 5 : -5), -HALF_W + 3, HALF_W - 3),
  };
  void foe;
}

export function carrierOf(teams) {
  for (const t of teams) {
    for (const p of t.players) if (p.hasBall) return p;
  }
  return null;
}

// Ball possession: a slow ball close to a player sticks to them; a fast
// ball can be trapped by the first player it meets. Called every tick.
export function resolvePossession(teams, ball) {
  const sp = Math.hypot(ball.vx, ball.vz);
  const carrier = carrierOf(teams);
  if (carrier) {
    // Keep the ball glued just ahead of the carrier's run.
    const d = dist2d(carrier.x, carrier.z, ball.x, ball.z);
    if (d < 1.6 && sp < 9) {
      ball.x = carrier.x + carrier.faceX * BALL_TUNING.dribbleOffset;
      ball.z = carrier.z + carrier.faceZ * BALL_TUNING.dribbleOffset;
      ball.y = BALL_TUNING.radius;
      ball.vx = carrier.vx * 0.85;
      ball.vz = carrier.vz * 0.85;
      ball.lastTouchTeam = carrier.team;
      return carrier;
    }
    carrier.hasBall = false;
  }
  // Loose ball: nearest player inside the trap radius takes it.
  if (sp < 12 && ball.y < 1.2) {
    const { player, dist } = nearestPlayer(teams, ball.x, ball.z);
    if (player && dist < BALL_TUNING.trapRadius) {
      for (const t of teams) for (const q of t.players) q.hasBall = false;
      player.hasBall = true;
      ball.lastTouchTeam = player.team;
      return player;
    }
  }
  return carrier;
}
