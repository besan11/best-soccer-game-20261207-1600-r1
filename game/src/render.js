// Striker Valley — the renderer: a small software 3D engine on a 2D
// canvas. Every world point is projected through the camera, every
// drawable is sorted far-to-near (painter's algorithm), and the pitch,
// goals, players, ball, crowd and particles are painted in that order.
// No library, no WebGL: plain canvas, so the game runs anywhere.

import { COLOURS, PITCH, PLAYER_TUNING } from './config.js';
import { project, v3, worldScale } from './vec3.js';
import {
  pitchStripes,
  pitchLines,
  pitchSpots,
  goalGeometry,
  stands,
  crowdDots,
  AD_BOARDS,
} from './pitch.js';

const STRIPES = pitchStripes();
const LINES = pitchLines();
const SPOTS = pitchSpots();
const STANDS = stands();
const CROWD = crowdDots();
const GOALS = [goalGeometry(-1), goalGeometry(1)];

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  return {
    ctx,
    w: canvas.width,
    h: canvas.height,
    resize(w, h) {
      canvas.width = w;
      canvas.height = h;
      this.w = w;
      this.h = h;
    },
  };
}

// Project a quad (4 world points) to screen space; null if any corner
// is behind the camera.
function projectQuad(lens, quad) {
  const pts = [];
  for (const p of quad) {
    const s = project(lens, v3(p.x, p.y, p.z));
    if (!s) return null;
    pts.push(s);
  }
  return pts;
}

function depthOfQuad(lens, quad) {
  let d = 0;
  for (const p of quad) d += Math.hypot(p.x - lens.pos.x, p.y - lens.pos.y, p.z - lens.pos.z);
  return d / quad.length;
}

function fillQuad(ctx, pts, fill) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(pts[0].sx, pts[0].sy);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].sx, pts[i].sy);
  ctx.closePath();
  ctx.fill();
}

function strokeQuad(ctx, pts, stroke, width) {
  ctx.strokeStyle = stroke;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(pts[0].sx, pts[0].sy);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].sx, pts[i].sy);
  ctx.closePath();
  ctx.stroke();
}

// One frame. `world` carries everything visible: lens, teams, ball,
// particles, crowd excitement (0..1), time, and the controlled player.
export function renderFrame(r, world) {
  const { ctx, w, h } = r;
  const lens = world.lens;
  const time = world.time;

  // --- Sky: vertical gradient + sun + drifting clouds (2D backdrop). ---
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, COLOURS.skyTop);
  sky.addColorStop(0.55, COLOURS.skyBottom);
  sky.addColorStop(0.55, '#8fce6e');
  sky.addColorStop(1, '#5da24f');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  // Sun.
  ctx.fillStyle = 'rgba(255, 244, 190, 0.95)';
  ctx.beginPath();
  ctx.arc(w * 0.82, h * 0.1, 34, 0, Math.PI * 2);
  ctx.fill();
  // Clouds drift slowly across the sky.
  ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
  for (let i = 0; i < 3; i++) {
    const cx = ((time * 6 + i * 420) % (w + 320)) - 160;
    const cy = 46 + i * 34;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 64, 15, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 44, cy + 6, 46, 12, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // --- Stands (far background) + crowd dots. ---
  for (const stand of STANDS) {
    const pts = projectQuad(lens, stand.corners);
    if (!pts) continue;
    fillQuad(ctx, pts, COLOURS.standBase);
    strokeQuad(ctx, pts, COLOURS.standRoof, 3);
  }
  const excite = world.crowdExcite || 0;
  for (const dot of CROWD) {
    const lift = excite * Math.abs(Math.sin(time * 9 + dot.jump * 12)) * 1.1;
    const s = project(lens, v3(dot.x, dot.y + lift, dot.z));
    if (!s) continue;
    const size = Math.max(2, s.scale * 0.55);
    ctx.fillStyle = dot.color;
    ctx.fillRect(s.sx - size / 2, s.sy - size / 2, size, size);
  }

  // --- Pitch: mowing stripes, then painted lines and spots. ---
  for (const stripe of STRIPES) {
    const pts = projectQuad(lens, stripe.corners);
    if (pts) fillQuad(ctx, pts, stripe.fill);
  }
  // Ad boards ringing the touchlines, with their painted slogans.
  drawAdBoards(ctx, lens, w, h);
  ctx.fillStyle = COLOURS.line;
  for (const quad of LINES) {
    const pts = projectQuad(lens, quad);
    if (pts) fillQuad(ctx, pts, COLOURS.line);
  }
  for (const spot of SPOTS) {
    const s = project(lens, v3(spot.x, 0.03, spot.z));
    if (!s) continue;
    const rad = Math.max(2, s.scale * spot.r);
    ctx.beginPath();
    ctx.arc(s.sx, s.sy, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  // --- Sorted actors: goals, players, ball, particles, far to near. ---
  const items = [];
  for (const g of GOALS) {
    items.push({ depth: depthOfQuad(lens, g.net.back), draw: () => drawGoal(ctx, lens, g) });
  }
  for (const team of world.teams) {
    for (const p of team.players) {
      const d = Math.hypot(p.x - lens.pos.x, p.y - lens.pos.y, p.z - lens.pos.z);
      items.push({ depth: d, draw: () => drawPlayer(ctx, lens, p, world) });
    }
  }
  const ball = world.ball;
  items.push({
    depth: Math.hypot(ball.x - lens.pos.x, ball.y - lens.pos.y, ball.z - lens.pos.z),
    draw: () => drawBall(ctx, lens, ball),
  });
  for (const pt of world.particles) {
    items.push({
      depth: Math.hypot(pt.x - lens.pos.x, pt.y - lens.pos.y, pt.z - lens.pos.z),
      draw: () => drawParticle(ctx, lens, pt),
    });
  }
  items.sort((a, b) => b.depth - a.depth);
  for (const it of items) it.draw();
}

function drawAdBoards(ctx, lens, w, h) {
  // Boards sit just outside the touchlines, facing the pitch.
  const boards = [];
  const n = AD_BOARDS.length;
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    const x = -PITCH.length / 2 + t * PITCH.length;
    boards.push({ x, z: PITCH.width / 2 + 1.2, text: AD_BOARDS[i], color: COLOURS.adBoard[i % 4] });
    boards.push({ x, z: -PITCH.width / 2 - 1.2, text: AD_BOARDS[(i + 2) % n], color: COLOURS.adBoard[(i + 1) % 4] });
  }
  for (const b of boards) {
    const base = project(lens, v3(b.x, 0, b.z));
    const top = project(lens, v3(b.x, 1.1, b.z));
    if (!base || !top) continue;
    const heightPx = Math.max(4, base.sy - top.sy);
    const widthPx = Math.max(10, worldScale(lens, base.depth) * 7.5);
    ctx.fillStyle = b.color;
    ctx.fillRect(base.sx - widthPx / 2, top.sy, widthPx, heightPx);
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold ${Math.max(7, heightPx * 0.62)}px "StrikerValley", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(b.text, base.sx, (top.sy + base.sy) / 2, widthPx - 4);
  }
}

function drawGoal(ctx, lens, g) {
  // Net: translucent panels so a ball inside still reads.
  for (const key of ['back', 'top', 'left', 'right']) {
    const pts = projectQuad(lens, g.net[key]);
    if (!pts) continue;
    fillQuad(ctx, pts, 'rgba(255, 255, 255, 0.16)');
    strokeQuad(ctx, pts, 'rgba(255, 255, 255, 0.55)', 1);
  }
  // Posts + crossbar: thick white bars.
  for (const post of g.posts) {
    const base = project(lens, v3(post.x, 0, post.z));
    const top = project(lens, v3(post.x, post.top, post.z));
    if (!base || !top) continue;
    const thick = Math.max(2, base.scale * 0.14);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = thick;
    ctx.beginPath();
    ctx.moveTo(base.sx, base.sy);
    ctx.lineTo(top.sx, top.sy);
    ctx.stroke();
  }
  const c0 = project(lens, v3(g.crossbar.x, g.crossbar.y, g.crossbar.z0));
  const c1 = project(lens, v3(g.crossbar.x, g.crossbar.y, g.crossbar.z1));
  if (c0 && c1) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(2, c0.scale * 0.14);
    ctx.beginPath();
    ctx.moveTo(c0.sx, c0.sy);
    ctx.lineTo(c1.sx, c1.sy);
    ctx.stroke();
  }
}

function drawPlayer(ctx, lens, p, world) {
  const feet = project(lens, v3(p.x, 0, p.z));
  if (!feet) return;
  const head = project(lens, v3(p.x, PLAYER_TUNING.height, p.z));
  const scale = feet.scale;
  const hPx = Math.max(8, feet.sy - (head ? head.sy : feet.sy - 30));
  const wPx = hPx * 0.42;

  // Contact shadow on the grass.
  ctx.fillStyle = COLOURS.shadow;
  ctx.beginPath();
  ctx.ellipse(feet.sx, feet.sy, wPx * 0.75, wPx * 0.28, 0, 0, Math.PI * 2);
  ctx.fill();

  // Controlled-player ring + arrow.
  if (world.controlled === p) {
    ctx.strokeStyle = '#22c55e';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(feet.sx, feet.sy, wPx * 0.95, wPx * 0.36, 0, 0, Math.PI * 2);
    ctx.stroke();
    const ay = (head ? head.sy : feet.sy - hPx) - hPx * 0.28;
    ctx.fillStyle = '#22c55e';
    ctx.beginPath();
    ctx.moveTo(feet.sx, ay + hPx * 0.16);
    ctx.lineTo(feet.sx - wPx * 0.22, ay);
    ctx.lineTo(feet.sx + wPx * 0.22, ay);
    ctx.closePath();
    ctx.fill();
  }

  // Run swing: legs scissor with the run phase.
  const swing = Math.sin(p.runPhase) * Math.min(1, p.speed / 6) * wPx * 0.22;
  const legH = hPx * 0.34;
  const torsoY = feet.sy - legH;
  const team = p.team === 0 ? '#f97316' : '#2563eb';
  const shirt = p.role === 'keeper' ? '#facc15' : team;
  const shirtDark = p.role === 'keeper' ? '#a16207' : p.team === 0 ? '#c2410c' : '#1e40af';
  const skin = ['#f1c27d', '#e0ac69', '#8d5524', '#ffdbac'][p.number % 4];

  // Legs (shorts colour) + socks.
  ctx.fillStyle = p.team === 0 ? '#1e293b' : '#f8fafc';
  ctx.fillRect(feet.sx - wPx * 0.22 + swing * 0.4, torsoY, wPx * 0.18, legH * 0.62);
  ctx.fillRect(feet.sx + wPx * 0.04 - swing * 0.4, torsoY, wPx * 0.18, legH * 0.62);
  // Torso (shirt) with a darker stripe.
  ctx.fillStyle = shirt;
  roundRect(ctx, feet.sx - wPx / 2, torsoY - hPx * 0.34, wPx, hPx * 0.36, wPx * 0.14);
  ctx.fill();
  ctx.fillStyle = shirtDark;
  ctx.fillRect(feet.sx - wPx / 2, torsoY - hPx * 0.06, wPx, hPx * 0.05);
  // Arms swing opposite the legs.
  ctx.strokeStyle = shirt;
  ctx.lineWidth = Math.max(2, wPx * 0.09);
  ctx.beginPath();
  ctx.moveTo(feet.sx - wPx * 0.52, torsoY - hPx * 0.28);
  ctx.lineTo(feet.sx - wPx * 0.62 - swing * 0.5, torsoY - hPx * 0.02);
  ctx.moveTo(feet.sx + wPx * 0.52, torsoY - hPx * 0.28);
  ctx.lineTo(feet.sx + wPx * 0.62 + swing * 0.5, torsoY - hPx * 0.02);
  ctx.stroke();
  // Head + hair.
  const headR = hPx * 0.13;
  const headY = torsoY - hPx * 0.34 - headR * 0.7;
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.arc(feet.sx, headY, headR, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1f2937';
  ctx.beginPath();
  ctx.arc(feet.sx, headY - headR * 0.25, headR * 0.95, Math.PI, Math.PI * 2);
  ctx.fill();
  // Shirt number, readable at a glance.
  if (hPx > 26) {
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold ${Math.round(hPx * 0.17)}px "StrikerValley", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(p.number), feet.sx, torsoY - hPx * 0.16);
  }
  // Stamina bar over the controlled player.
  if (world.controlled === p) {
    const bw = wPx * 1.5;
    const bx = feet.sx - bw / 2;
    const by = (head ? head.sy : feet.sy - hPx) - hPx * 0.42;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
    ctx.fillRect(bx, by, bw, 5);
    ctx.fillStyle = p.stamina > 30 ? '#22c55e' : '#f97316';
    ctx.fillRect(bx, by, bw * (p.stamina / 100), 5);
  }
}

function drawBall(ctx, lens, ball) {
  const ground = project(lens, v3(ball.x, 0, ball.z));
  const pos = project(lens, v3(ball.x, ball.y, ball.z));
  if (!pos) return;
  // Shadow shrinks and fades as the ball climbs.
  if (ground) {
    const hFrac = Math.min(1, ball.y / 8);
    const r = Math.max(2, ground.scale * 0.45 * (1 - hFrac * 0.55));
    ctx.fillStyle = `rgba(2, 20, 8, ${0.35 * (1 - hFrac * 0.7)})`;
    ctx.beginPath();
    ctx.ellipse(ground.sx, ground.sy, r, r * 0.36, 0, 0, Math.PI * 2);
    ctx.fill();
    // Height tether: a thin line from shadow to ball.
    if (ball.y > 1.2) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(ground.sx, ground.sy);
      ctx.lineTo(pos.sx, pos.sy);
      ctx.stroke();
    }
  }
  // Motion streak: the last few positions, fading.
  for (let i = 0; i < ball.trail.length; i++) {
    const t = ball.trail[i];
    const s = project(lens, v3(t.x, t.y, t.z));
    if (!s) continue;
    const a = (i / ball.trail.length) * 0.25;
    ctx.fillStyle = `rgba(255, 255, 255, ${a})`;
    ctx.beginPath();
    ctx.arc(s.sx, s.sy, Math.max(1, s.scale * 0.3), 0, Math.PI * 2);
    ctx.fill();
  }
  // The ball itself: white, with two dark panels that rotate as it rolls.
  const r = Math.max(3, pos.scale * 0.45);
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.arc(pos.sx, pos.sy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 1;
  ctx.stroke();
  const ang = ball.rolling / 0.45;
  ctx.fillStyle = '#1e293b';
  for (const off of [0, Math.PI * 0.9]) {
    const px = pos.sx + Math.cos(ang + off) * r * 0.45;
    const py = pos.sy + Math.sin(ang + off) * r * 0.45;
    ctx.beginPath();
    ctx.arc(px, py, r * 0.22, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawParticle(ctx, lens, pt) {
  const s = project(lens, v3(pt.x, pt.y, pt.z));
  if (!s) return;
  const size = Math.max(2, s.scale * pt.size);
  ctx.save();
  ctx.translate(s.sx, s.sy);
  ctx.rotate(pt.rot);
  ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
  ctx.fillStyle = pt.color;
  ctx.fillRect(-size / 2, -size / 2, size, size * 0.6);
  ctx.restore();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
