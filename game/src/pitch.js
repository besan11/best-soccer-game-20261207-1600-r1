// Striker Valley — the stadium: pitch stripes, painted lines, goals with
// nets, stands full of crowd dots, ad boards and floodlights. Everything
// here is data the renderer draws; nothing here moves.

import { PITCH, COLOURS, mulberry32 } from './config.js';

const HALF_L = PITCH.length / 2;
const HALF_W = PITCH.width / 2;

// Mowing stripes along the pitch length (12 bands, alternating greens).
export function pitchStripes() {
  const bands = [];
  const n = 12;
  const step = PITCH.length / n;
  for (let i = 0; i < n; i++) {
    const x0 = -HALF_L + i * step;
    bands.push({
      corners: [
        { x: x0, y: 0, z: -HALF_W },
        { x: x0 + step, y: 0, z: -HALF_W },
        { x: x0 + step, y: 0, z: HALF_W },
        { x: x0, y: 0, z: HALF_W },
      ],
      fill: i % 2 === 0 ? COLOURS.grassA : COLOURS.grassB,
    });
  }
  return bands;
}

// One painted line = a thin flat quad just above the grass (y = 0.03).
function lineQuad(x0, z0, x1, z1, width) {
  const dx = x1 - x0;
  const dz = z1 - z0;
  const len = Math.hypot(dx, dz) || 1;
  const nx = (-dz / len) * (width / 2);
  const nz = (dx / len) * (width / 2);
  const y = 0.03;
  return [
    { x: x0 + nx, y, z: z0 + nz },
    { x: x1 + nx, y, z: z1 + nz },
    { x: x1 - nx, y, z: z1 - nz },
    { x: x0 - nx, y, z: z0 - nz },
  ];
}

// A circle on the grass (centre circle, penalty arcs, corner arcs) as a
// chain of short line quads.
function circleQuads(cx, cz, radius, a0, a1, width) {
  const quads = [];
  const steps = Math.max(6, Math.floor(((a1 - a0) / (Math.PI * 2)) * 48));
  for (let i = 0; i < steps; i++) {
    const t0 = a0 + ((a1 - a0) * i) / steps;
    const t1 = a0 + ((a1 - a0) * (i + 1)) / steps;
    quads.push(
      lineQuad(
        cx + Math.cos(t0) * radius,
        cz + Math.sin(t0) * radius,
        cx + Math.cos(t1) * radius,
        cz + Math.sin(t1) * radius,
        width,
      ),
    );
  }
  return quads;
}

export function pitchLines() {
  const w = 0.28; // line width in metres
  const quads = [];
  const hw = PITCH.boxWidth / 2;
  const sw = PITCH.sixYardWidth / 2;
  // Boundary + halfway line.
  quads.push(lineQuad(-HALF_L, -HALF_W, HALF_L, -HALF_W, w));
  quads.push(lineQuad(-HALF_L, HALF_W, HALF_L, HALF_W, w));
  quads.push(lineQuad(-HALF_L, -HALF_W, -HALF_L, HALF_W, w));
  quads.push(lineQuad(HALF_L, -HALF_W, HALF_L, HALF_W, w));
  quads.push(lineQuad(0, -HALF_W, 0, HALF_W, w));
  // Centre circle + spot.
  quads.push(...circleQuads(0, 0, PITCH.centreRadius, 0, Math.PI * 2, w));
  for (const s of [-1, 1]) {
    const gx = s * HALF_L;
    const dir = -s; // boxes open toward the centre
    // Penalty box: three sides.
    quads.push(lineQuad(gx, -hw, gx + dir * PITCH.boxLength, -hw, w));
    quads.push(lineQuad(gx, hw, gx + dir * PITCH.boxLength, hw, w));
    quads.push(
      lineQuad(gx + dir * PITCH.boxLength, -hw, gx + dir * PITCH.boxLength, hw, w),
    );
    // Six-yard box.
    quads.push(lineQuad(gx, -sw, gx + dir * PITCH.sixYardLength, -sw, w));
    quads.push(lineQuad(gx, sw, gx + dir * PITCH.sixYardLength, sw, w));
    quads.push(
      lineQuad(gx + dir * PITCH.sixYardLength, -sw, gx + dir * PITCH.sixYardLength, sw, w),
    );
    // Penalty arc: the part of the spot circle outside the box. The chord
    // where circle meets box edge gives the half-angle by acos.
    const px = gx + dir * PITCH.spotDistance;
    const arcA = Math.acos(
      (PITCH.boxLength - PITCH.spotDistance) / PITCH.centreRadius,
    );
    const base = s === 1 ? Math.PI : 0;
    quads.push(
      ...circleQuads(px, 0, PITCH.centreRadius, base - arcA, base + arcA, w),
    );
    // Corner arcs: quarter circles tucked inside the pitch.
    for (const cz of [-HALF_W, HALF_W]) {
      let a0;
      let a1;
      if (s === 1 && cz < 0) { a0 = Math.PI / 2; a1 = Math.PI; }
      else if (s === 1) { a0 = Math.PI; a1 = Math.PI * 1.5; }
      else if (cz < 0) { a0 = 0; a1 = Math.PI / 2; }
      else { a0 = Math.PI * 1.5; a1 = Math.PI * 2; }
      quads.push(...circleQuads(gx, cz, PITCH.cornerRadius, a0, a1, w));
    }
  }
  return quads;
}

// Penalty spot + centre spot, drawn as small flat discs (fan of quads).
export function pitchSpots() {
  const spots = [{ x: 0, z: 0 }];
  for (const s of [-1, 1]) spots.push({ x: s * (HALF_L - PITCH.spotDistance), z: 0 });
  return spots.map((c) => ({ x: c.x, z: c.z, r: 0.22 }));
}

// One goal: posts, crossbar and a net box. side -1 = the -x goal,
// side +1 = the +x goal. The net is translucent so the ball reads inside it.
export function goalGeometry(side) {
  const gx = side * HALF_L;
  const hw = PITCH.goalWidth / 2;
  const h = PITCH.goalHeight;
  const d = PITCH.goalDepth;
  const out = side; // net extends away from the pitch
  return {
    side,
    posts: [
      { x: gx, y: 0, z: -hw, top: h },
      { x: gx, y: 0, z: hw, top: h },
    ],
    crossbar: { x: gx, y: h, z0: -hw, z1: hw },
    net: {
      back: [
        { x: gx + out * d, y: 0, z: -hw },
        { x: gx + out * d, y: 0, z: hw },
        { x: gx + out * d, y: h, z: hw },
        { x: gx + out * d, y: h, z: -hw },
      ],
      top: [
        { x: gx, y: h, z: -hw },
        { x: gx, y: h, z: hw },
        { x: gx + out * d, y: h, z: hw },
        { x: gx + out * d, y: h, z: -hw },
      ],
      left: [
        { x: gx, y: 0, z: -hw },
        { x: gx + out * d, y: 0, z: -hw },
        { x: gx + out * d, y: h, z: -hw },
        { x: gx, y: h, z: -hw },
      ],
      right: [
        { x: gx, y: 0, z: hw },
        { x: gx + out * d, y: 0, z: hw },
        { x: gx + out * d, y: h, z: hw },
        { x: gx, y: h, z: hw },
      ],
    },
  };
}

// Four stands: sloped banks around the pitch with a roof strip. Each
// stand is a quad (base edge, top edge) the renderer fills dark, then
// the crowd dots sit on it.
export function stands() {
  const out = 9; // gap between touchline and stand base
  const rise = 7;
  const top = 13;
  const mk = (corners) => ({ corners });
  return [
    // North (+z side) and south (-z side): long stands.
    mk([
      { x: -HALF_L - out, y: 0.4, z: HALF_W + out },
      { x: HALF_L + out, y: 0.4, z: HALF_W + out },
      { x: HALF_L + out + 3, y: rise, z: HALF_W + out + top },
      { x: -HALF_L - out - 3, y: rise, z: HALF_W + out + top },
    ]),
    mk([
      { x: -HALF_L - out, y: 0.4, z: -HALF_W - out },
      { x: HALF_L + out, y: 0.4, z: -HALF_W - out },
      { x: HALF_L + out + 3, y: rise, z: -HALF_W - out - top },
      { x: -HALF_L - out - 3, y: rise, z: -HALF_W - out - top },
    ]),
    // East (+x end) and west (-x end): short stands behind the goals.
    mk([
      { x: HALF_L + out, y: 0.4, z: -HALF_W - out },
      { x: HALF_L + out, y: 0.4, z: HALF_W + out },
      { x: HALF_L + out + top, y: rise, z: HALF_W + out + 3 },
      { x: HALF_L + out + top, y: rise, z: -HALF_W - out - 3 },
    ]),
    mk([
      { x: -HALF_L - out, y: 0.4, z: -HALF_W - out },
      { x: -HALF_L - out, y: 0.4, z: HALF_W + out },
      { x: -HALF_L - out - top, y: rise, z: HALF_W + out + 3 },
      { x: -HALF_L - out - top, y: rise, z: -HALF_W - out - 3 },
    ]),
  ];
}

// Crowd dots: fixed seats on the four stands, coloured from a seeded
// shuffle so the crowd looks the same in every run. Each dot knows its
// stand slope so the renderer can lift it when the crowd jumps.
export function crowdDots() {
  const rng = mulberry32(20261207);
  const dots = [];
  const palette = COLOURS.crowdDots;
  const addStand = (u0, u1, v0, v1, fixed, axis, count) => {
    for (let i = 0; i < count; i++) {
      const u = u0 + rng() * (u1 - u0);
      const v = v0 + rng() * (v1 - v0);
      // v = 0 at the stand base, 1 at the top; height rises with v.
      const y = 0.6 + v * 6.4;
      const p = { x: 0, y, z: 0 };
      if (axis === 'z') {
        p.x = u;
        p.z = fixed + (fixed > 0 ? v * 13 : -v * 13);
      } else {
        p.z = u;
        p.x = fixed + (fixed > 0 ? v * 13 : -v * 13);
      }
      dots.push({ ...p, color: palette[Math.floor(rng() * palette.length)], jump: rng() });
    }
  };
  addStand(-HALF_L - 8, HALF_L + 8, 0, 1, HALF_W + 9, 'z', 340);
  addStand(-HALF_L - 8, HALF_L + 8, 0, 1, -HALF_W - 9, 'z', 340);
  addStand(-HALF_W - 8, HALF_W + 8, 0, 1, HALF_L + 9, 'x', 190);
  addStand(-HALF_W - 8, HALF_W + 8, 0, 1, -HALF_L - 9, 'x', 190);
  return dots;
}

// Ad boards ringing the pitch (text the renderer paints on them).
export const AD_BOARDS = [
  'STRIKER VALLEY',
  'MAKE.FUN',
  'FOXES FC',
  'ROVERS FC',
  'TOP BIN ENERGY',
  'VALLEY COLA',
];
