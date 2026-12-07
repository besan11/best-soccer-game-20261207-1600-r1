# Striker Valley — builder notes (round 1)

## What it is

A 3D chase-cam soccer game written from scratch in one session, no engine
and no copied code: a software perspective renderer on a 2D canvas, ball
physics (bounce, spin, lift), 5 v 5 team AI, and a match that can end
(2:00 clock, kick-offs, throw-ins, goal kicks, corners, full-time screen).

## The one measurable edge

The cover frame is a broadcast shot that shows the complete match in one
frame — striped pitch with marked areas, both goals with nets, both teams
in readable kits, the ball mid-pass, the scoreboard (FOXES 1–0 ROVERS)
and the clock (01:13). The chase camera is the playing camera: it rides
behind the controlled player and looks toward the ball and the goal.

## Judged criteria, and where each lives

1. Complete soccer game — `match.js` (kick-off, goals, restarts, clock,
   full time) + `hud.js` (scoreboard + clock always on screen).
2. Fun and depth — passing to a lead target, pressing, charged shots,
   stamina-gated sprinting, AI support runs and keeper dives.
3. Feel and polish — shots rise and bend with spin, the ball leaves a
   motion streak, the crowd jumps and confetti falls on a goal, the
   frame shudders (screen shake) as the crowd erupts, the whistle and
   crowd are synthesised WebAudio.
4. Look and originality — original teams (Valley Foxes / Harbour Rovers),
   original stadium, striped pitch, ad boards, floodlit sky. No real
   club, player or commercial game is named or drawn.
5. Structure — one job per file, named for what it does (see README).

## Honest limits

- AI teammates sometimes bunch on the ball side; the press is tuned
  gentle so a human dribbler is not stripped instantly.
- No offside, no fouls, no extra time: the 2:00 clock ends the match
  and the full-time screen is the result.
- Sound is synthesised (no recorded crowd), and it stays silent until
  the first key/click (browser autoplay rules).
- The broadcast camera can clip a near stand corner at extreme angles;
  the staged cover angle was picked to avoid it.

## Files

- `game/src/config.js` — every tuning number in one place.
- `game/src/vec3.js` — vectors + perspective projection + mouse aiming.
- `game/src/pitch.js` — stripes, lines, goals, stands, crowd seats.
- `game/src/ball.js` — ball physics + goal/out verdicts.
- `game/src/players.js` — entities, human moves, AI, possession.
- `game/src/camera.js` — chase + broadcast cameras.
- `game/src/render.js` — software 3D renderer (painter's algorithm).
- `game/src/hud.js` — scoreboard, clock, banners, title, full time.
- `game/src/audio.js` — synthesised whistle/kick/crowd/horn.
- `game/src/input.js` — keyboard + mouse state.
- `game/src/match.js` — match state machine + restarts + human actions.
- `game/src/shots.js` — deterministic staged states for screenshots.
- `game/src/main.js` — loop, camera wiring, `?shot=` staging.
- `game/fonts/DejaVuSans-Bold.ttf` — DejaVu Sans Bold (free licence,
  see https://dejavu-fonts.github.io/), bundled so the game needs no
  network font.
- `main.ts` — copies game/ + screenshots/ to /output, writes dossier.json.
- `vendor/makefun-game.ts` — the kit's library, unchanged.

## Self-checks run locally (before submit)

- `node --check` on every game/src/*.js file.
- `MAKEFUN_OUTPUT_DIR=out node main.ts` writes dossier.json cleanly.
- Screenshots captured from the live game in headless Chromium
  (`?shot=cover|play|goal|end`, seed 7), converted to JPEG within the
  gate caps (≤256 KiB, long side ≤1280, short side ≥480).
- No network references in game/: grep for `http://`, `https://`, `//`
  finds only the font format string and comments, no loads.
