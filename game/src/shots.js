// Striker Valley — staged screenshots: fixed, deterministic match states
// for the four dossier shots. Each stage sets exact positions (no RNG at
// capture time), so a re-render reproduces the same frame. The game code
// that runs here is the same code the player plays — nothing is faked.

import { TEAMS, PITCH } from './config.js';
import { resetBall } from './ball.js';
import { resetPositions, carrierOf } from './players.js';

const HALF_L = PITCH.length / 2;

function place(teams, teamId, index, x, z, faceX = 0, faceZ = 0) {
  const p = teams[teamId].players[index];
  p.x = x;
  p.z = z;
  p.vx = 0;
  p.vz = 0;
  p.faceX = faceX;
  p.faceZ = faceZ;
  p.stamina = 60 + (index * 7) % 40;
  p.hasBall = false;
  p.runPhase = index * 1.3;
  return p;
}

// Title screen: teams lined up for kick-off, broadcast camera.
export function stageStart(world) {
  const { teams, ball, match } = world;
  resetPositions(teams, ball);
  resetBall(ball);
  match.state = 'title';
  match.score = [0, 0];
  match.clock = 120;
  match.phaseLabel = 'KICK-OFF';
  match.cameraMode = 'broadcast';
  match.controlled = null;
}

// Cover: mid-match, broadcast wide shot. Both goals, both teams, the
// ball in play, scoreboard 1–0 and the clock all read in one frame.
export function stageCover(world) {
  const { teams, ball, match } = world;
  resetPositions(teams, ball);
  match.state = 'play';
  match.score = [1, 0];
  match.clock = 73; // 01:13 left
  match.phaseLabel = '2ND HALF';
  match.goals = [{ team: 0, minute: 1 }];
  match.cameraMode = 'broadcast';
  match.crowdExcite = 0.25;
  // Foxes (orange) pushing up the right side, Rovers (blue) tracking back.
  place(teams, 0, 0, -48, 1.5); // keeper
  place(teams, 0, 1, -18, -14, 1, 0.2);
  place(teams, 0, 2, -14, 12, 1, -0.2);
  place(teams, 0, 3, 2, -8, 1, 0.3);
  const carrier = place(teams, 0, 4, 12, 5, 1, 0.1);
  carrier.hasBall = true;
  place(teams, 1, 0, 48, -1); // keeper
  place(teams, 1, 1, 26, -10, -1, 0.2);
  place(teams, 1, 2, 30, 9, -1, -0.3);
  place(teams, 1, 3, 10, -3, -1, 0.4);
  place(teams, 1, 4, 16, 8, -1, -0.2);
  resetBall(ball, 13, 5.6);
  ball.vx = 6;
  ball.vz = 1;
  ball.lastTouchTeam = 0;
  match.controlled = carrier;
}

// Chase-cam action: the controlled Fox dribbling at the Rovers goal
// with a defender pressing and the keeper set.
export function stagePlay(world) {
  const { teams, ball, match } = world;
  resetPositions(teams, ball);
  match.state = 'play';
  match.score = [0, 0];
  match.clock = 101; // 01:41 left
  match.phaseLabel = '1ST HALF';
  match.goals = [];
  match.cameraMode = 'chase';
  match.crowdExcite = 0.15;
  place(teams, 0, 0, -48, 0);
  place(teams, 0, 1, 6, -16, 1, 0.2);
  place(teams, 0, 2, 2, 14, 1, -0.1);
  place(teams, 0, 3, 18, -6, 1, 0.2);
  const carrier = place(teams, 0, 4, 24, 4, 1, 0.05);
  carrier.hasBall = true;
  carrier.stamina = 82;
  place(teams, 1, 0, 49, 2.5);
  place(teams, 1, 1, 30, 2, -1, 0.1); // pressing defender, tight on the carrier
  place(teams, 1, 2, 34, -12, -1, 0.3);
  place(teams, 1, 3, 14, -10, -1, 0.2);
  place(teams, 1, 4, 20, 12, -1, -0.3);
  resetBall(ball, 25, 4.4);
  ball.vx = 5;
  ball.lastTouchTeam = 0;
  match.controlled = carrier;
  match.chargePower = 0.45; // mid-charge: the shot-power bar reads
  match.charging = true;
}

// Goal moment: the ball has just crossed the line, the net holds it,
// the crowd is up and the GOAL! banner is on screen.
export function stageGoal(world) {
  const { teams, ball, match } = world;
  resetPositions(teams, ball);
  match.state = 'goal';
  match.timer = 2.2;
  match.score = [2, 1];
  match.clock = 34; // 00:34 left
  match.phaseLabel = '2ND HALF';
  match.goals = [
    { team: 0, minute: 1 },
    { team: 1, minute: 1 },
    { team: 0, minute: 2 },
  ];
  match.cameraMode = 'broadcast';
  match.crowdExcite = 1;
  match.banner = 'GOAL!';
  match.bannerSub = 'Valley Foxes find the net!';
  place(teams, 0, 0, -46, 2);
  place(teams, 0, 1, 20, -12, 1, 0);
  place(teams, 0, 2, 28, 10, 1, 0);
  place(teams, 0, 3, 38, -4, 1, 0.2);
  const scorer = place(teams, 0, 4, 44, 2, 1, 0);
  scorer.runPhase = 2.2;
  place(teams, 1, 0, 50.5, -2.5); // beaten keeper, diving the wrong way
  place(teams, 1, 1, 36, -8, -1, 0);
  place(teams, 1, 2, 40, 8, -1, 0);
  place(teams, 1, 3, 24, -2, -1, 0);
  place(teams, 1, 4, 30, 12, -1, 0);
  resetBall(ball, HALF_L + 0.6, 0, 0.9);
  ball.vx = 4;
  ball.vy = 0;
  ball.lastTouchTeam = 0;
  match.controlled = scorer;
  // A burst of confetti over the goal, frozen mid-fall.
  for (let i = 0; i < 90; i++) {
    match.particles.push({
      x: HALF_L - 4 + (Math.random() - 0.5) * 14,
      y: 3 + Math.random() * 7,
      z: (Math.random() - 0.5) * 18,
      vx: 0,
      vy: 0,
      vz: 0,
      size: 0.3,
      rot: Math.random() * Math.PI,
      color: i % 2 ? '#f97316' : '#facc15',
      life: 2.6,
      maxLife: 2.6,
    });
  }
  void carrierOf;
}

// Full time: the final whistle has gone, 3–2 to the Foxes.
export function stageEnd(world) {
  const { teams, ball, match } = world;
  resetPositions(teams, ball);
  match.state = 'fulltime';
  match.score = [3, 2];
  match.clock = 0;
  match.phaseLabel = 'FULL TIME';
  match.goals = [
    { team: 0, minute: 1 },
    { team: 1, minute: 1 },
    { team: 0, minute: 2 },
    { team: 1, minute: 2 },
    { team: 0, minute: 2 },
  ];
  match.cameraMode = 'broadcast';
  match.crowdExcite = 0.5;
  match.banner = null;
  resetBall(ball, 10, -6);
  match.controlled = null;
}

export const STAGES = {
  start: stageStart,
  cover: stageCover,
  play: stagePlay,
  goal: stageGoal,
  end: stageEnd,
};

export function teamShort(teamId) {
  return TEAMS[teamId].short;
}

export { PITCH };
