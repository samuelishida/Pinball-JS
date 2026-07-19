// Pinball: Space Cadet — main entry point
// Game loop, entity initialization, input wiring, game flow, mission & rank systems.

import { gameState, emit, on } from './state.js';
import { Vec2, GRAVITY, FRICTION, MAX_SPEED, collideCircleCircle, collideCircleLine, collideFlipper, detectBallDrain } from './physics.js';
import { Ball, Flipper, Bumper, Target, Plunger, Wall, GameOverlay } from './entities.js';
import { initAudio, playBumperHit, playFlipperClick, playBallDrain, playScoreBlip, playTiltAlarm, playMissionComplete } from './audio.js';
import { updateScoreDisplay, updateBallCount, updateMissionLog, updateRankDisplay, showGameOver, showReady } from './ui.js';

// ============================================================
//  Constants
// ============================================================

const SUB_STEPS = 6;
const CANVAS_W = 450;
const CANVAS_H = 750;

// Tilt recovery timer (ms)
const TILT_RECOVERY_MS = 15000;

// Rank progression thresholds (cumulative missions completed)
const RANKS = [
  { name: 'Cadet', missions: 0, multiplier: 1 },
  { name: 'Ensign', missions: 3, multiplier: 2 },
  { name: 'Lieutenant', missions: 6, multiplier: 3 },
  { name: 'Commander', missions: 9, multiplier: 4 },
  { name: 'Captain', missions: 12, multiplier: 5 },
  { name: 'Admiral', missions: 15, multiplier: 6 },
  { name: 'Fleet Admiral', missions: 18, multiplier: 10 },
];

// Mission definitions
const MISSIONS = [
  { name: 'Science Mission', objective: 'Hit all 3 bumpers', timeLimit: 30, reward: 2000 },
  { name: 'Deploy Probe', objective: 'Hit right bumper 3×', timeLimit: 20, reward: 1500 },
  { name: 'Power Surge', objective: 'Hit flipper bottom 5×', timeLimit: 25, reward: 1000 },
  { name: 'Target Practice', objective: 'Hit all 3 targets', timeLimit: 15, reward: 2500 },
  { name: 'Orbit Insertion', objective: 'Keep ball above Y=400 for 10s', timeLimit: 30, reward: 3000 },
];

// ============================================================
//  Wall segments
// ============================================================

const wallSegments = [
  { start: new Vec2(80, 50), end: new Vec2(120, 30) },
  { start: new Vec2(120, 30), end: new Vec2(180, 25) },
  { start: new Vec2(180, 25), end: new Vec2(270, 25) },
  { start: new Vec2(270, 25), end: new Vec2(330, 30) },
  { start: new Vec2(330, 30), end: new Vec2(370, 50) },
  { start: new Vec2(80, 50), end: new Vec2(50, 200) },
  { start: new Vec2(50, 200), end: new Vec2(60, 400) },
  { start: new Vec2(60, 400), end: new Vec2(80, 550) },
  { start: new Vec2(80, 550), end: new Vec2(120, 650) },
  { start: new Vec2(120, 650), end: new Vec2(100, 720) },
  { start: new Vec2(100, 720), end: new Vec2(150, 740) },
  { start: new Vec2(350, 50), end: new Vec2(380, 200) },
  { start: new Vec2(380, 200), end: new Vec2(390, 600) },
  { start: new Vec2(400, 600), end: new Vec2(370, 650) },
  { start: new Vec2(370, 650), end: new Vec2(330, 720) },
  { start: new Vec2(330, 720), end: new Vec2(280, 740) },
  { start: new Vec2(450, 50), end: new Vec2(450, 700) },
  { start: new Vec2(390, 50), end: new Vec2(450, 80) },
  { start: new Vec2(450, 700), end: new Vec2(420, 720) },
];

// ============================================================
//  Entity references
// ============================================================

let ball;
let leftFlipper;
let rightFlipper;
let bumpers;
let targets;
let plunger;
let wall;
let overlay;

// Input state
const keys = {};

// Timing
let lastTimestamp = 0;
let tiltRecoveryTimer = null;

// Mission tracking
let bumperHitSet = new Set();
let rightBumperHitCount = 0;
let flipperHitCount = 0;
let targetHitSet = new Set();
let orbitTime = 0;

// ============================================================
//  Canvas setup
// ============================================================

const canvas = document.getElementById('pinballCanvas');
const ctx = canvas.getContext('2d');

// ============================================================
//  Initialization
// ============================================================

function init() {
  resetGame();
  createEntities();
  updateHUD();
  showReady(ctx);
  requestAnimationFrame(gameLoop);
}

function createEntities() {
  ball = new Ball(425, 600);
  leftFlipper = new Flipper(160, 680, 'left');
  rightFlipper = new Flipper(290, 680, 'right');
  bumpers = [
    new Bumper(180, 180, 500),
    new Bumper(270, 180, 500),
    new Bumper(225, 240, 500),
  ];
  targets = [
    new Target(140, 350, 200),
    new Target(180, 350, 200),
    new Target(220, 350, 200),
  ];
  plunger = new Plunger();
  wall = new Wall(wallSegments);
  overlay = new GameOverlay();
}

function resetGame() {
  gameState.score = 0;
  gameState.balls = 3;
  gameState.rank = 'Cadet';
  gameState.rankMultiplier = 1;
  gameState.missionsCompleted = 0;
  gameState.currentMission = null;
  gameState.missionTimer = 0;
  gameState.isTilt = false;
  gameState.tiltCounter = 0;
  gameState.tiltTimestamps = [];
  gameState.ballDrainCountdown = 0;
  gameState.gamePhase = 'plunger';
  gameState.bonusMultiplier = 1;
  gameState.outlaneLeft = false;
  gameState.outlaneRight = false;

  if (tiltRecoveryTimer) {
    clearTimeout(tiltRecoveryTimer);
    tiltRecoveryTimer = null;
  }

  resetMissionTracking();
  createEntities();
}

function resetMissionTracking() {
  bumperHitSet = new Set();
  rightBumperHitCount = 0;
  flipperHitCount = 0;
  targetHitSet = new Set();
  orbitTime = 0;
}

// ============================================================
//  HUD update
// ============================================================

function updateHUD() {
  updateScoreDisplay(gameState.score);
  updateBallCount(gameState.balls);
  updateRankDisplay(gameState.rank, gameState.rankMultiplier);
}

// ============================================================
//  Game loop
// ============================================================

function gameLoop(timestamp) {
  const rawDt = (timestamp - lastTimestamp) / 1000;
  lastTimestamp = timestamp;

  // Clamp dt to prevent huge jumps after tab switch
  const dt = Math.min(rawDt, 0.05);

  // Clear canvas
  ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);

  // Draw background
  drawBackground();

  if (gameState.gamePhase === 'gameover') {
    // Just draw game over overlay
    wall.draw(ctx);
    bumpers.forEach(b => b.draw(ctx));
    targets.forEach(t => t.draw(ctx));
    leftFlipper.draw(ctx);
    rightFlipper.draw(ctx);
    overlay.draw(ctx);
    requestAnimationFrame(gameLoop);
    return;
  }

  // Update entities
  updateEntities();

  // Physics sub-steps
  const subDt = 1 / SUB_STEPS;
  for (let i = 0; i < SUB_STEPS; i++) {
    if (ball.active && gameState.gamePhase === 'playing') {
      physicsStep(subDt);
    }
  }

  // Game logic (once per frame)
  updateGameLogic(dt);

  // Render
  wall.draw(ctx);
  bumpers.forEach(b => b.draw(ctx));
  targets.forEach(t => t.draw(ctx));
  leftFlipper.draw(ctx);
  rightFlipper.draw(ctx);
  plunger.draw(ctx);
  ball.draw(ctx);
  overlay.draw(ctx);

  // Mission timer overlay
  if (gameState.currentMission && gameState.missionTimer > 0) {
    drawMissionTimer();
  }

  requestAnimationFrame(gameLoop);
}

// ============================================================
//  Entity updates
// ============================================================

function updateEntities() {
  // Flipper state from keys
  if (!gameState.isTilt) {
    leftFlipper.isRising = keys['ShiftLeft'] || keys['ArrowLeft'] || keys['KeyZ'];
    rightFlipper.isRising = keys['ShiftRight'] || keys['ArrowRight'] || keys['KeyX'];
  }

  leftFlipper.update();
  rightFlipper.update();
  bumpers.forEach(b => b.update());
  targets.forEach(t => t.update());
  plunger.update();
  overlay.update();

  // Plunger charging
  if (gameState.gamePhase === 'plunger' && (keys['Space'] || keys[' '])) {
    plunger.charge();
  }
}

// ============================================================
//  Physics step (called SUB_STEPS times per frame)
// ============================================================

function physicsStep(subDt) {
  // Gravity
  ball.vel.y += GRAVITY * subDt;

  // Friction
  ball.vel = ball.vel.mul(Math.pow(FRICTION, subDt));

  // Move ball
  ball.pos = ball.pos.add(ball.vel.mul(subDt));

  // Clamp speed
  const speed = ball.vel.length();
  if (speed > MAX_SPEED) {
    ball.vel = ball.vel.normalize().mul(MAX_SPEED);
  }

  // Wall collisions
  for (const seg of wallSegments) {
    collideCircleLine(ball, seg.start, seg.end);
  }

  // Bumper collisions
  for (let i = 0; i < bumpers.length; i++) {
    if (collideCircleCircle(ball, bumpers[i])) {
      bumpers[i].hit();
      playBumperHit();
      playScoreBlip();

      // Mission tracking
      bumperHitSet.add(i);
      if (i === 1) rightBumperHitCount++; // right bumper at index 1
    }
  }

  // Target collisions
  for (let i = 0; i < targets.length; i++) {
    if (targets[i].active && ball.pos.y > targets[i].pos.y - targets[i].height / 2 &&
        ball.pos.y < targets[i].pos.y + targets[i].height / 2 &&
        ball.pos.x > targets[i].pos.x - targets[i].width / 2 - ball.radius &&
        ball.pos.x < targets[i].pos.x + targets[i].width / 2 + ball.radius) {
      targets[i].hit();
      playScoreBlip();

      // Mission tracking
      targetHitSet.add(i);
    }
  }

  // Flipper collisions
  if (!gameState.isTilt) {
    if (collideFlipper(ball, leftFlipper)) {
      flipperHitCount++;
    }
    if (collideFlipper(ball, rightFlipper)) {
      flipperHitCount++;
    }
  }

  // Orbit tracking
  if (ball.pos.y < 400) {
    orbitTime += 1 / 60; // approximate seconds per frame
  } else {
    orbitTime = 0;
  }
}

// ============================================================
//  Game logic updates (once per frame)
// ============================================================

function updateGameLogic(dt) {
  // Plunger phase: fire on space release
  if (gameState.gamePhase === 'plunger') {
    if (!keys['Space'] && !keys[' '] && plunger.compression > 0) {
      plunger.fire(ball);
      gameState.gamePhase = 'playing';
      emit('flipper-activate', { side: 'launch' });

      // Maybe assign a mission
      if (!gameState.currentMission && Math.random() < 0.4) {
        assignMission();
      }
    }
  }

  // Playing phase: check drain / outlane
  if (gameState.gamePhase === 'playing') {
    // Left outlane (replay - no ball lost)
    if (ball.pos.x < 120 && ball.pos.y > 600) {
      gameState.outlaneLeft = true;
      respawnBall();
      return;
    }

    // Right outlane (drain)
    if (ball.pos.x > 330 && ball.pos.y > 600) {
      gameState.outlaneRight = true;
      loseBall();
      return;
    }

    // Ball drain (past flippers)
    if (detectBallDrain(ball)) {
      gameState.ballDrainCountdown -= dt;
      if (gameState.ballDrainCountdown <= 0) {
        loseBall();
      }
    }
  }

  // Mission timer
  if (gameState.currentMission && gameState.missionTimer > 0) {
    gameState.missionTimer -= dt;
    if (gameState.missionTimer <= 0) {
      // Mission timeout
      updateMissionLog(`Mission failed: ${gameState.currentMission.name}`);
      gameState.currentMission = null;
      resetMissionTracking();
    } else {
      checkMissionComplete();
    }
  }

  // Tilt recovery timer
  if (gameState.isTilt && tiltRecoveryTimer === null) {
    tiltRecoveryTimer = setTimeout(() => {
      gameState.isTilt = false;
      tiltRecoveryTimer = null;
      updateMissionLog('Tilt recovered.');
    }, TILT_RECOVERY_MS);
  }
}

// ============================================================
//  Mission system
// ============================================================

function assignMission() {
  const mission = MISSIONS[Math.floor(Math.random() * MISSIONS.length)];
  gameState.currentMission = { ...mission };
  gameState.missionTimer = mission.timeLimit;
  resetMissionTracking();
  updateMissionLog(`Mission: ${mission.name} — ${mission.objective}`);
}

function checkMissionComplete() {
  if (!gameState.currentMission) return;

  let complete = false;

  switch (gameState.currentMission.name) {
    case 'Science Mission':
      complete = bumperHitSet.size >= 3;
      break;
    case 'Deploy Probe':
      complete = rightBumperHitCount >= 3;
      break;
    case 'Power Surge':
      complete = flipperHitCount >= 5;
      break;
    case 'Target Practice':
      complete = targetHitSet.size >= 3;
      break;
    case 'Orbit Insertion':
      complete = orbitTime >= 10;
      break;
  }

  if (complete) {
    completeMission();
  }
}

function completeMission() {
  const reward = gameState.currentMission.reward * gameState.rankMultiplier;
  gameState.score += reward;
  gameState.missionsCompleted++;
  emit('mission-complete', { mission: gameState.currentMission.name });
  playMissionComplete();
  updateMissionLog(`✓ ${gameState.currentMission.name} complete! +${reward}`);
  gameState.currentMission = null;
  resetMissionTracking();

  // Check rank progression
  checkRankUp();
  updateHUD();
}

// ============================================================
//  Rank system
// ============================================================

function checkRankUp() {
  for (let i = RANKS.length - 1; i >= 0; i--) {
    if (gameState.missionsCompleted >= RANKS[i].missions) {
      if (gameState.rank !== RANKS[i].name) {
        gameState.rank = RANKS[i].name;
        gameState.rankMultiplier = RANKS[i].multiplier;
        gameState.score += 5000; // rank-up bonus
        emit('rank-up', { rank: gameState.rank });
        updateMissionLog(`🎖 Rank up: ${gameState.rank}! (×${gameState.rankMultiplier})`);
      }
      break;
    }
  }
}

// ============================================================
//  Ball drain / respawn
// ============================================================

function loseBall() {
  playBallDrain();
  gameState.balls--;
  updateBallCount(gameState.balls);
  emit('ball-drain', {});

  if (gameState.isTilt) {
    gameState.isTilt = false;
    if (tiltRecoveryTimer) {
      clearTimeout(tiltRecoveryTimer);
      tiltRecoveryTimer = null;
    }
  }

  if (gameState.balls <= 0) {
    gameState.gamePhase = 'gameover';
    overlay.show('GAME OVER', `Final Score: ${String(gameState.score).padStart(7, '0')}`);
    updateMissionLog(`Game Over! Final rank: ${gameState.rank}`);
  } else {
    respawnBall();
  }
}

function respawnBall() {
  gameState.gamePhase = 'plunger';
  gameState.outlaneLeft = false;
  gameState.outlaneRight = false;
  gameState.ballDrainCountdown = 2;

  ball.active = false;
  ball.pos = new Vec2(425, 600);
  ball.vel = new Vec2(0, 0);
  plunger.compression = 0;
  plunger.isCharging = false;

  resetMissionTracking();
}

// ============================================================
//  Tilt handling
// ============================================================

function handleTilt() {
  const now = Date.now();
  gameState.tiltTimestamps.push(now);

  // Evict old timestamps (> 5 seconds ago)
  gameState.tiltTimestamps = gameState.tiltTimestamps.filter(t => now - t < 5000);

  if (gameState.tiltTimestamps.length > 3 && !gameState.isTilt) {
    gameState.isTilt = true;
    emit('tilt-triggered', {});
    playTiltAlarm();
    updateMissionLog('⚠ TILT! Flippers disabled.');
  }
}

// ============================================================
//  Drawing helpers
// ============================================================

function drawBackground() {
  // Dark gradient background
  const grad = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
  grad.addColorStop(0, '#0a0a1a');
  grad.addColorStop(1, '#151528');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

  // Subtle grid pattern
  ctx.strokeStyle = 'rgba(0, 229, 255, 0.03)';
  ctx.lineWidth = 1;
  for (let x = 0; x < CANVAS_W; x += 30) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, CANVAS_H);
    ctx.stroke();
  }
  for (let y = 0; y < CANVAS_H; y += 30) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(CANVAS_W, y);
    ctx.stroke();
  }
}

function drawMissionTimer() {
  ctx.save();
  ctx.fillStyle = '#ffaa00';
  ctx.font = 'bold 16px monospace';
  ctx.textAlign = 'center';
  ctx.shadowColor = '#ffaa00';
  ctx.shadowBlur = 10;
  ctx.fillText(
    `${gameState.currentMission.name}: ${Math.ceil(gameState.missionTimer)}s`,
    CANVAS_W / 2,
    20
  );
  ctx.restore();
}

// ============================================================
//  Input handling
// ============================================================

window.addEventListener('keydown', (e) => {
  // Initialize audio on first keypress
  if (!window.audioInitialized) {
    initAudio();
    window.audioInitialized = true;
  }

  keys[e.code] = true;

  // Prevent scrolling for game keys
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
    e.preventDefault();
  }

  // Tilt key (T)
  if (e.code === 'KeyT') {
    handleTilt();
  }

  // Restart on game over
  if (gameState.gamePhase === 'gameover' && (e.code === 'Space' || e.code === 'Enter')) {
    resetGame();
    updateHUD();
    showReady(ctx);
  }
});

window.addEventListener('keyup', (e) => {
  keys[e.code] = false;
});

// ============================================================
//  Event bus wiring
// ============================================================

on('score-change', () => {
  updateScoreDisplay(gameState.score);
});

on('ball-drain', () => {
  // Handled in loseBall()
});

on('tilt-triggered', () => {
  // Handled in handleTilt()
});

on('mission-complete', () => {
  // Handled in completeMission()
});

on('rank-up', () => {
  updateRankDisplay(gameState.rank, gameState.rankMultiplier);
});

// ============================================================
//  Boot
// ============================================================

init();
