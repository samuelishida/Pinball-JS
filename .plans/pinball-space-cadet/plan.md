# Pinball: Space Cadet (HTML5 Canvas + Vanilla JS)

## Context
Build a complete 2D pinball game in the browser, emulating the classic "Space Cadet" from Windows XP. Pure HTML5 Canvas for rendering, vanilla ES6+ JavaScript for physics and game logic — no external frameworks. The game includes bumpers, flippers, a plunger, scoring, ranked missions, tilt mechanics, sound effects (Web Audio API), and a retro-neon CRT-style HUD.

## Assumptions and decisions
- Decision: No `.agents/standards/` or `.agents/common-mistakes/` exist in this workspace — fresh project. Source: directory scan.
- Decision: Module structure uses ES6 `import`/`export` with a `<script type="module">` tag in `index.html`. Source: user spec + modern JS best practice.
- Decision: Canvas is fixed at 450×750px, centered on screen via CSS flexbox. Source: user spec.
- Decision: Physics uses **6 sub-steps per frame** to prevent tunneling. Source: user-confirmed (4-8 range).
- Decision: Sound effects synthesized entirely with Web Audio API (oscillators + noise), zero external files. Source: user-confirmed.
- Decision: Visual style is modern solid colors with neon glow effects on bumpers and flippers. Source: user-confirmed.
- Decision: Ball starts with 3 lives; draining past flippers triggers a countdown then loses a ball. Game over at 0 balls. Source: user-confirmed.
- Decision: The game **requires a local HTTP server** (`npx serve .` or `python3 -m http.server 8000`). ES6 `import`/`export` with `<script type="module">` does not work over `file://` due to CORS. Source: browser security behavior.
- Decision: No build step — files run directly from the server, no bundler needed. Source: user spec + CORS constraint.

## Files to touch

### index.html
- What changes: Canvas element, right-side HUD panel, `<script type="module" src="js/main.js">`.
- Structure: Two-column flex layout. Left column = `<canvas id="pinballCanvas" width="450" height="750">`. Right column = CRT-styled HUD div with score, ball count, mission log, rank display.
- Integration points: `main.js` mounts as the entry point.

### style.css
- What changes: Retro Windows XP / CRT monitor styling, neon glow on canvas border, centering, responsive layout.
- Key styles: `@font-face` or system monospace for HUD, dark background, scanline overlay effect via CSS pseudo-element, neon box-shadow on canvas.
- Data shapes: N/A (CSS).

### js/main.js
- What changes: Game loop (`requestAnimationFrame`), state management, entity initialization, input wiring, game-over / restart flow, outlane handling.
- Functions:
  - `init()` — boot everything, create entities, start loop.
  - `gameLoop(timestamp)` — delta-time calculation → update physics (sub-stepped) → render → repeat.
  - `updateGameLogic()` — called once per frame (not per sub-step): checks phase transitions.
    - Phase `'plunger'`: ball in plunger lane, waiting for space to launch.
    - Phase `'playing'`: normal gameplay, physics active.
    - Phase `'draining'`: ball fell off playfield, show "BALL LOST" overlay, decrement `numBalls`.
    - Phase `'gameover'`: `numBalls === 0`, show final score + rank, restart prompt.
    - **Left outlane → replay**: call `respawnBall()` without ball loss, transition back to `'plunger'`.
    - **Right outlane → drain**: call `loseBall()`, decrement `numBalls`, if `numBalls > 0` → `'plunger'`, else → `'gameover'`.
  - `resetGame()` — full state reset (score, balls, rank, missions).
  - `loseBall()` — countdown animation → decrement ball count → check game over → respawn at plunger.
  - `respawnBall()` — reset ball position to plunger lane, zero velocity, switch phase to `'plunger'`.
- State shape:
  ```js
  const gameState = {
    score: 0,
    balls: 3,
    rank: 'Cadet',
    rankMultiplier: 1,
    missionsCompleted: 0,
    currentMission: null,
    missionTimer: 0,
    isTilt: false,
    tiltCounter: 0,
    tiltTimestamps: [],
    ballDrainCountdown: 0,
    gamePhase: 'idle' // 'plunger' | 'playing' | 'draining' | 'gameover'
  };
  ```
- Integration points: imports `physics.js`, `entities.js`, `ui.js`.

### js/state.js
- What changes: Central state module to avoid circular imports. Exports the shared game state and an event bus for cross-module communication.
- Functions:
  - Exports `gameState` object (mutable, imported by all modules).
  - `emit(event, data)` — simple pub/sub event emitter.
  - `on(event, callback)` — register event listener.
  - Events: `'bumper-hit'`, `'flipper-activate'`, `'ball-drain'`, `'score-change'`, `'tilt-triggered'`, `'mission-complete'`, `'rank-up'`.
- Data shapes:
  ```js
  export const gameState = {
    score: 0,
    balls: 3,
    rank: 'Cadet',
    rankMultiplier: 1,
    missionsCompleted: 0,
    currentMission: null,
    missionTimer: 0,
    isTilt: false,
    tiltCounter: 0,
    tiltTimestamps: [],
    ballDrainCountdown: 0,
    gamePhase: 'idle', // 'plunger' | 'playing' | 'draining' | 'gameover'
    bonusMultiplier: 1, // 1x → 2x → 4x → 10x from target bank
    outlaneLeft: false, // left outlane = replay in Space Cadet
    outlaneRight: false  // right outlane = drain
  };
  ```
- Integration points: imported by `main.js`, `ui.js`, `entities.js`; `audio.js` listens to events via `on()`.

### js/physics.js
- What changes: Vector2D utility, gravity, friction, collision detection & resolution, ball-drain detection.
- Functions:
  - `class Vec2 { x, y, add(), sub(), mul(), dot(), length(), normalize(), reflect(normal) }`
  - `applyGravity(ball, dt)` — `ball.vel.y += GRAVITY * dt`; `GRAVITY = 0.4` (tunable, higher than initial 0.2 for proper pinball feel).
  - `applyFriction(ball)` — `ball.vel.mul(0.995)`.
  - `collideCircleCircle(ball, bumper)` — overlap detection, reposition, reflect with `bounciness = 1.6`.
  - `collideCircleLine(ball, lineStart, lineEnd)` — closest point on segment, reflect velocity off line normal.
  - `collideFlipper(ball, flipper)` — like circle-line but adds `flipper.angularVelocity` impulse when flipper is rising.
  - `detectBallDrain(ball)` — returns true if `ball.pos.y > 740` AND ball is between flipper pivot X range (`150 < ball.pos.x < 300`). Triggers `'ball-drain'` event.
  - `detectOutlane(ball)` — left outlane: `ball.pos.x < 120 && ball.pos.y > 600`; right outlane: `ball.pos.x > 330 && ball.pos.y > 600`. Sets `gameState.outlaneLeft` or `gameState.outlaneRight`.
  - `updatePhysics(ball, entities, dt)` — master physics step called 6× per frame.
- Data shapes: `Vec2` for positions/velocities, line segments as `{start: Vec2, end: Vec2}`.
- Error paths: All collision resolvers clamp velocities to a max speed (`maxSpeed = 18`) to prevent tunneling even with sub-stepping.

### Wall segment coordinates (complete table layout)
The `Wall` class in `entities.js` uses these explicit segment endpoints for the playfield boundary:
```js
const wallSegments = [
  // Top arc (approximated as connected segments)
  { start: Vec2(80, 50), end: Vec2(120, 30) },
  { start: Vec2(120, 30), end: Vec2(180, 25) },
  { start: Vec2(180, 25), end: Vec2(270, 25) },
  { start: Vec2(270, 25), end: Vec2(330, 30) },
  { start: Vec2(330, 30), end: Vec2(370, 50) },
  // Left upper wall → left outlane
  { start: Vec2(80, 50), end: Vec2(50, 200) },
  { start: Vec2(50, 200), end: Vec2(60, 400) },
  { start: Vec2(60, 400), end: Vec2(80, 550) },
  { start: Vec2(80, 550), end: Vec2(120, 650) }, // left inlane guide
  { start: Vec2(120, 650), end: Vec2(100, 720) }, // left outlane wall
  { start: Vec2(100, 720), end: Vec2(150, 740) }, // left drain floor
  // Right upper wall → plunger lane divider
  { start: Vec2(370, 50), end: Vec2(400, 200) },
  { start: Vec2(400, 200), end: Vec2(400, 600) }, // plunger lane left wall
  { start: Vec2(400, 600), end: Vec2(370, 650) }, // right inlane guide
  { start: Vec2(370, 650), end: Vec2(330, 720) }, // right outlane wall
  { start: Vec2(330, 720), end: Vec2(280, 740) }, // right drain floor
  // Plunger lane right wall
  { start: Vec2(450, 50), end: Vec2(450, 700) },
  { start: Vec2(450, 50), end: Vec2(370, 50) },   // top right to plunger lane
  { start: Vec2(450, 700), end: Vec2(420, 720) }, // plunger lane bottom
];
```
- Left outlane (ball exits left past flipper): triggers replay — ball respawns at plunger without losing a ball.
- Right outlane (ball exits right past flipper): counts as drain — loses a ball.

### js/entities.js
- What changes: All game entity classes with `update()` and `draw(ctx)` methods. Note: this will be a large file (~300-400 lines) containing 6+ classes.
- Classes:
  - `class Ball { pos: Vec2, vel: Vec2, radius: 8, mass: 1, draw(ctx) }`
  - `class Flipper { pivot: Vec2, length: 70, restAngle, activeAngle, currentAngle, angularVelocity, isRising, side: 'left'|'right', update(dt), draw(ctx) }`
    - Left: pivot `(160, 680)`, rest `30°`, active `-20°`.
    - Right: pivot `(290, 680)`, rest `150°`, active `200°`.
    - Angular interpolation uses eased lerp for snappy response.
  - `class Bumper { pos: Vec2, radius: 20, lit: false, bounceForce: 1.6, update(), draw(ctx) }`
    - Positions: `(180,180)`, `(270,180)`, `(225,240)`.
    - Neon glow effect via `ctx.shadowBlur` when lit; pre-rendered to offscreen canvas for performance.
  - `class Target { pos: Vec2, width, height, hit: false, update(), draw(ctx) }`
    - Bank of 3 targets at `(140, 350)`, `(180, 350)`, `(220, 350)`; all hit → activate bonus multiplier (2x → 4x → 10x).
  - `class Plunger { x: 420, y, springHeight, maxForce: 12, currentForce, k: 0.15, update(dt), draw(ctx) }`
    - Canaleta vertical at x=420..450. Spring rectangle animates down on key hold.
    - Launch velocity: `ball.vel.y = -k * currentForce` on release (where `k = 0.15`, `maxForce = 12`, giving max launch speed of ~1.8 px/frame per sub-step).
  - `class Wall { segments: [{start: Vec2, end: Vec2}], draw(ctx) }`
    - Segments defined by the wall coordinate table in `physics.js` section above.
- Integration points: each entity's `draw()` uses Canvas 2D API; physics.js handles collision against entity shapes; entities emit events via `state.js` event bus on score-worthy actions.

## Scoring Reference Table
| Event | Base Points | With Bonus Multiplier | Notes |
|-------|-----------|----------------------|-------|
| Bumper hit | +500 | × bonusMultiplier | +1000 if bumper light is ON |
| Target hit | +200 | × bonusMultiplier | All 3 hit → advance multiplier tier |
| Flipper hit (bottom) | +50 | — | Prevents instant drain |
| Left outlane (replay) | +0 | — | Ball respawns, no ball lost |
| Right outlane (drain) | +0 | — | Loses a ball |
| Mission complete | +2000 | × rankMultiplier | Varies by mission difficulty |
| Rank-up bonus | +5000 | — | Awarded on each rank promotion |

## Rank Progression Table
| Rank | Missions Required | Multiplier |
|------|-------------------|------------|
| Cadet | 0 | ×1 |
| Ensign | 3 | ×2 |
| Lieutenant | 6 | ×3 |
| Commander | 9 | ×4 |
| Captain | 12 | ×5 |
| Admiral | 15 | ×6 |
| Fleet Admiral | 18 | ×10 |

## Mission Definition Table
| Mission Name | Trigger | Objective | Time Limit | Reward |
|-------------|---------|-----------|------------|--------|
| Science Mission | Launch lane pass | Hit all 3 bumpers | 30s | +2000 pts |
| Deploy Probe | Launch lane pass | Hit right bumper 3× | 20s | +1500 pts |
| Power Surge | Launch lane pass | Hit flipper bottom 5× | 25s | +1000 pts |
| Target Practice | Launch lane pass | Hit all 3 targets | 15s | +2500 pts |
| Orbit Insertion | Launch lane pass | Keep ball above Y=400 for 10s | 30s | +3000 pts |
- Missions are chosen randomly from the table when the ball passes the launch-lane trigger zone (top of plunger canaleta, `y < 100` in plunger lane).
- On timeout: mission fails, lights reset, no penalty beyond lost opportunity.
- On success: emits `'mission-complete'` event, increments `missionsCompleted`, checks for rank-up.

## Tilt Mechanics Detail
- `tiltTimestamps` array: on each tilt key press, push `Date.now()` and evict entries older than 5 seconds (`tiltTimestamps = tiltTimestamps.filter(t => Date.now() - t < 5000)`).
- If `tiltTimestamps.length > 3` after eviction → `isTilt = true`, flippers locked, `'tilt-triggered'` event fires.
- Tilt recovery: `isTilt` resets to `false` on the next ball drain (when `loseBall()` is called) or after 15 seconds of no tilt-key presses, whichever comes first.

### js/ui.js
- What changes: DOM-based HUD updates and canvas overlay rendering.
- Functions:
  - `updateScoreDisplay(score)` — update DOM element with formatted score (e.g., `0001500`).
  - `updateBallCount(balls)` — show remaining balls as lit indicators.
  - `updateMissionLog(text)` — dynamic mission status text.
  - `updateRankDisplay(rank, multiplier)` — large text + graphical rank indicator.
  - `drawLightGrid(ctx, pattern)` — render lit/unlit bulbs on canvas overlay.
  - `showGameOver(ctx)` / `showReady(ctx)` — full-screen overlay messages.
- Data shapes: reads from `gameState` (imported or passed as argument).

### js/audio.js
- What changes: Web Audio API sound synthesis.
- Functions:
  - `initAudio()` — create `AudioContext` on first user interaction (required by browsers).
  - `playBumperHit()` — short high-frequency sine burst with rapid decay.
  - `playFlipperClick()` — low-frequency click sound.
  - `playBallDrain()` — descending tone sweep.
  - `playScoreBlip()` — quick ascending blip for point increments.
  - `playTiltAlarm()` — harsh buzz tone repeated.
  - `playMissionComplete()` — ascending arpeggio.
- Integration points: called from `main.js` and `entities.js` on relevant events.

## Edge cases
- **Ball tunneling through thin walls**: mitigated by 6 physics sub-steps + max speed clamp of 18 px/frame per sub-step.
- **Ball stuck in corner**: periodic position sanity check — if ball velocity drops below threshold near a wall, nudge it outward along the wall normal.
- **Rapid key mashing (tilt)**: tilt timestamps array tracks presses within a 5-second sliding window; >3 presses triggers TILT state.
- **AudioContext not resumed**: `initAudio()` defers context creation until first keypress (browser autoplay policy).
- **Mission timer expires**: mission fails, lights reset, new mission can trigger on next launch-lane pass.
- **Game over flow**: at 0 balls, show game-over overlay → press Space to restart with full state reset.
- **Ball in plunger vs ball in play**: Space key behavior switches based on `gamePhase` — prevent conflicting inputs.

## Verification
- Run: open `index.html` via a local HTTP server (`npx serve .` or `python3 -m http.server 8000`).
- Tests to add/update: no test framework for this project (pure browser game). Manual verification covers all paths.
- Manual verification checklist:
  1. Ball launches from plunger with variable force based on hold duration.
  2. Ball bounces off bumpers with satisfying impulse (+500 points each).
  3. Left/right flippers respond to Left/Right Shift respectively.
  4. Ball drains → countdown → ball count decrements → respawns at plunger.
  5. Tilt activates after rapid key presses → flippers disabled.
  6. Missions appear when ball passes launch-lane trigger → timer counts down.
  7. Rank progresses after 3 missions completed → multiplier increases.
  8. Sound effects play on bumper hits, flipper activation, ball drain, tilt, mission complete.
  9. HUD updates correctly: score, balls remaining, rank, mission log.
  10. Game over at 0 balls → restart works.
- Done criteria: Opening `index.html` in a browser presents a fully playable pinball game matching the Space Cadet specification, stable at 60 FPS, with all scoring, missions, tilt, sounds, and neon visuals working.

## Standards / common-mistakes referenced
- None (fresh project, no `.agents/` directory present).

## Estimated scope
**L** — 7 files, custom physics engine, entity system, state management, sound synthesis, CRT UI, mission system, tilt mechanics. Approximately 1800–2800 lines of code across all files (entities.js alone will be ~400-500 lines with all 6+ classes).

## Open questions (CONSIDER from review)
- **Event-driven architecture**: consider using a more formal event system (like EventEmitter pattern) instead of simple pub/sub, if the game grows in complexity.
- **Vec2 as plain object vs class**: Vec2 could be a plain `{x, y}` object with static helper functions instead of instance methods — reduces allocation overhead per frame.
- **shadowBlur performance**: neon glow via `ctx.shadowBlur` can be expensive; pre-render glowing entities to offscreen canvases, then blit the pre-rendered images each frame.
- **Fixed timestep accumulator**: for deterministic physics, consider a fixed-timestep game loop (accumulate dt, run physics in fixed 16.67ms chunks) rather than variable dt per frame.
- **localStorage for high scores**: persist best score and rank achieved via `localStorage` so players can track progress across sessions.
- **Browser compatibility**: Web Audio API and ES6 modules work in all modern browsers (Chrome 61+, Firefox 54+, Safari 11+). Older Edge Legacy or IE11 are not supported.
