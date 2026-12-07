// Striker Valley — constants: pitch, teams, match rules, tuning.
// One place for every number the rest of the game reads, so a balance
// change never means hunting through the renderer or the AI.

export const PITCH = {
  length: 104, // x: -52 .. 52, goals on the x ends
  width: 68, // z: -34 .. 34
  goalWidth: 7.32, // z: -3.66 .. 3.66
  goalHeight: 2.44,
  goalDepth: 2.5,
  boxLength: 16.5, // penalty box depth from the goal line
  boxWidth: 40.32,
  sixYardLength: 5.5,
  sixYardWidth: 18.32,
  spotDistance: 11, // penalty spot from the goal line
  centreRadius: 9.15,
  cornerRadius: 1,
};

export const MATCH = {
  durationSec: 120, // a full match lasts two minutes
  kickoffPauseSec: 1.2,
  goalCelebrateSec: 2.8,
  throwInPauseSec: 0.8,
  maxPlayersPerTeam: 5, // 1 keeper + 4 outfield
};

export const TEAMS = [
  {
    id: 0,
    name: 'VALLEY FOXES',
    short: 'FOXES',
    attackDir: 1, // attacks the +x goal
    shirt: '#f97316',
    shirtDark: '#c2410c',
    shorts: '#1e293b',
    socks: '#f97316',
    skin: ['#f1c27d', '#e0ac69', '#8d5524', '#ffdbac'],
  },
  {
    id: 1,
    name: 'HARBOUR ROVERS',
    short: 'ROVERS',
    attackDir: -1, // attacks the -x goal
    shirt: '#2563eb',
    shirtDark: '#1e40af',
    shorts: '#f8fafc',
    socks: '#2563eb',
    skin: ['#f1c27d', '#e0ac69', '#8d5524', '#ffdbac'],
  },
];

export const BALL_TUNING = {
  radius: 0.45,
  friction: 0.55, // ground decel, metres per second squared
  airDrag: 0.12,
  bounce: 0.55,
  gravity: 18,
  maxSpeed: 34,
  dribbleOffset: 0.95,
  trapRadius: 0.95,
};

export const PLAYER_TUNING = {
  radius: 0.55,
  height: 1.8,
  walkSpeed: 7.2,
  sprintSpeed: 10.6,
  accel: 34,
  staminaMax: 100,
  staminaDrain: 24, // per second while sprinting
  staminaRegen: 13,
  staminaSprintFloor: 18, // below this, sprint is refused
  tackleCooldownSec: 1.1,
  tackleRange: 1.5,
  shootCooldownSec: 0.9,
  passCooldownSec: 0.5,
  aiReactionSec: 0.22,
};

export const CAMERA_TUNING = {
  fovDeg: 55,
  chaseDistance: 13.5,
  chaseHeight: 6.2,
  chaseLookAhead: 7,
  broadcastPos: [-64, 40, -46],
  broadcastTarget: [6, 0, 0],
  smooth: 6.5, // camera follow lerp rate per second
};

export const COLOURS = {
  grassA: '#3f9e4d',
  grassB: '#379245',
  line: '#f8fafc',
  skyTop: '#7db8e8',
  skyBottom: '#dceefb',
  standBase: '#334155',
  standRoof: '#1e293b',
  crowdDots: ['#f97316', '#f8fafc', '#facc15', '#38bdf8', '#f472b6', '#a3e635'],
  adBoard: ['#f97316', '#2563eb', '#facc15', '#0ea5e9'],
  shadow: 'rgba(2, 20, 8, 0.35)',
  hudPanel: 'rgba(10, 25, 15, 0.82)',
  hudLine: 'rgba(255, 255, 255, 0.25)',
};

// Deterministic RNG (mulberry32) so staged screenshots render identically.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function dist2d(ax, az, bx, bz) {
  const dx = ax - bx;
  const dz = az - bz;
  return Math.sqrt(dx * dx + dz * dz);
}
