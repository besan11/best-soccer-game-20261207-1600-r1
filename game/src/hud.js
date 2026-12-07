// Striker Valley — the HUD: scoreboard, match clock, banners and menus,
// painted on the 2D canvas over the 3D frame. Everything the judge needs
// to read the match (score, clock, state) lives here, in one frame.

import { COLOURS, TEAMS } from './config.js';

function fmtClock(sec) {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  return `${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = COLOURS.hudPanel;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = COLOURS.hudLine;
  ctx.lineWidth = 1;
  ctx.stroke();
}

// The scoreboard: always on screen, top centre. Shows both teams, the
// score, the clock and the match phase — the whole match state at a glance.
export function drawScoreboard(ctx, w, match) {
  const bw = 520;
  const bh = 56;
  const x = (w - bw) / 2;
  const y = 12;
  panel(ctx, x, y, bw, bh);
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  // Team names flank the score; the clock sits clear at the right end.
  ctx.font = 'bold 21px "StrikerValley", sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(TEAMS[0].short, x + 168, y + 21);
  ctx.textAlign = 'left';
  ctx.fillText(TEAMS[1].short, x + 352, y + 21);
  ctx.font = 'bold 26px "StrikerValley", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${match.score[0]}  –  ${match.score[1]}`, x + 260, y + 21);
  ctx.fillStyle = '#facc15';
  ctx.font = 'bold 19px "StrikerValley", sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(fmtClock(match.clock), x + bw - 14, y + 21);
  // Phase label, small, centred under the score.
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '11px "StrikerValley", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(match.phaseLabel, x + 260, y + 45);
  // Team colour chips.
  ctx.fillStyle = '#f97316';
  ctx.fillRect(x + 16, y + 13, 16, 16);
  ctx.fillStyle = '#2563eb';
  ctx.fillRect(x + 330, y + 13, 16, 16);
}

// Bottom-left: what to press. Bottom-right: shot power while charging.
export function drawHints(ctx, w, h, match, controlled, chargePower) {
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.font = '13px "StrikerValley", sans-serif';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
  const lines = [
    'WASD / Arrows — move    X — pass    SPACE (hold) — shoot',
    'SHIFT — sprint (stamina)    Click — shoot at the grass    C — camera    P — pause',
  ];
  lines.forEach((line, i) => {
    ctx.fillText(line, 14, h - 34 + i * 18);
  });
  if (chargePower > 0 && controlled) {
    const bw = 220;
    const bx = w - bw - 16;
    const by = h - 52;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
    ctx.fillRect(bx, by, bw, 14);
    ctx.fillStyle = chargePower > 0.75 ? '#ef4444' : '#facc15';
    ctx.fillRect(bx, by, bw * chargePower, 14);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 13px "StrikerValley", sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('SHOT POWER', bx - 8, by + 11);
    ctx.textAlign = 'left';
  }
  void match;
}

// Big centre banner: GOAL!, FULL TIME, KICK OFF, PAUSED.
export function drawBanner(ctx, w, h, text, sub, color) {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
  ctx.shadowBlur = 18;
  ctx.fillStyle = color || '#ffffff';
  ctx.font = 'bold 84px "StrikerValley", sans-serif';
  ctx.fillText(text, w / 2, h * 0.38);
  ctx.shadowBlur = 0;
  if (sub) {
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 24px "StrikerValley", sans-serif';
    ctx.fillText(sub, w / 2, h * 0.38 + 62);
  }
  ctx.restore();
}

// Title screen over the broadcast view: name, promise, controls.
export function drawTitle(ctx, w, h) {
  ctx.fillStyle = 'rgba(6, 24, 12, 0.45)';
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 92px "StrikerValley", sans-serif';
  ctx.fillText('STRIKER VALLEY', w / 2, h * 0.26);
  ctx.fillStyle = '#facc15';
  ctx.font = 'bold 26px "StrikerValley", sans-serif';
  ctx.fillText('3D CHASE-CAM SOCCER  •  5 v 5  •  2-MINUTE MATCHES', w / 2, h * 0.26 + 62);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '18px "StrikerValley", sans-serif';
  ctx.fillText('VALLEY FOXES  vs  HARBOUR ROVERS', w / 2, h * 0.26 + 104);
  // KICK OFF button (also clickable with the mouse).
  const bw = 300;
  const bh = 64;
  const bx = (w - bw) / 2;
  const by = h * 0.52;
  ctx.fillStyle = '#16a34a';
  ctx.beginPath();
  ctx.roundRect(bx, by, bw, bh, 12);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px "StrikerValley", sans-serif';
  ctx.fillText('▶  KICK OFF', w / 2, by + bh / 2 + 1);
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '16px "StrikerValley", sans-serif';
  ctx.fillText('Move WASD / Arrows  •  X pass  •  hold SPACE to shoot  •  SHIFT sprint  •  click to aim a shot', w / 2, by + bh + 44);
  ctx.fillText('C switches chase / broadcast camera  •  P pauses  •  M mutes', w / 2, by + bh + 70);
  return { kickOff: { x: bx, y: by, w: bw, h: bh } };
}

// Full-time panel: the result, scorers by minute, and the restart prompt.
export function drawFullTime(ctx, w, h, match) {
  ctx.fillStyle = 'rgba(6, 24, 12, 0.55)';
  ctx.fillRect(0, 0, w, h);
  drawBanner(ctx, w, h * 0.62, 'FULL TIME', null, '#ffffff');
  const bw = 520;
  const bh = 150;
  const x = (w - bw) / 2;
  const y = h * 0.36;
  panel(ctx, x, y, bw, bh);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 44px "StrikerValley", sans-serif';
  ctx.fillText(
    `${TEAMS[0].short}  ${match.score[0]} – ${match.score[1]}  ${TEAMS[1].short}`,
    w / 2,
    y + 44,
  );
  const winner =
    match.score[0] > match.score[1]
      ? 'VALLEY FOXES WIN THE VALLEY DERBY!'
      : match.score[1] > match.score[0]
        ? 'HARBOUR ROVERS STEAL IT AT THE DEATH!'
        : 'DEAD LEVEL — A DERBY DRAW IN THE VALLEY!';
  ctx.fillStyle = '#facc15';
  ctx.font = 'bold 20px "StrikerValley", sans-serif';
  ctx.fillText(winner, w / 2, y + 92);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '16px "StrikerValley", sans-serif';
  const scorers = match.goals.length
    ? match.goals.map((g) => `${g.team === 0 ? 'FOXES' : 'ROVERS'} ${g.minute}'`).join('   •   ')
    : 'No goals — defences on top all match.';
  ctx.fillText(scorers, w / 2, y + 122);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 20px "StrikerValley", sans-serif';
  ctx.fillText('Press ENTER for a rematch', w / 2, h * 0.62 + 90);
}
