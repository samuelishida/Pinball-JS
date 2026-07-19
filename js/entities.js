// All game entity classes for Pinball: Space Cadet.
// Each entity has update() and draw(ctx) methods.
// Coordinates match the plan specification.

import { gameState, emit } from './state.js';
import { Vec2, collideCircleCircle, collideFlipper } from './physics.js';

// ============================================================
//  Ball
// ============================================================

export class Ball {
  constructor(x, y) {
    this.pos = new Vec2(x, y);
    this.vel = new Vec2(0, 0);
    this.radius = 8;
    this.active = false;
  }

  update() {
    if (!this.active) return;
  }

  draw(ctx) {
    if (!this.active) return;

    // Outer glow
    ctx.save();
    ctx.shadowColor = '#00ffcc';
    ctx.shadowBlur = 15;
    ctx.beginPath();
    ctx.arc(this.pos.x, this.pos.y, this.radius, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.restore();

    // Inner highlight
    ctx.beginPath();
    ctx.arc(this.pos.x - 2, this.pos.y - 2, this.radius * 0.4, 0, Math.PI * 2);
    ctx.fillStyle = '#ccffff';
    ctx.fill();
  }
}

// ============================================================
//  Flipper
// ============================================================

export class Flipper {
  constructor(pivotX, pivotY, side) {
    this.pivot = new Vec2(pivotX, pivotY);
    this.side = side; // 'left' | 'right'
    this.length = 60;
    this.thickness = 10;
    // Canvas: positive y is DOWN. Rest = pointing DOWN-inward, Active = pointing UP-inward.
    // Left flipper: rest = 30° (down-right), active = -30° (up-right)
    // Right flipper: rest = 150° (down-left), active = 210° (up-left)
    this.angle = side === 'left' ? Math.PI / 6 : 5 * Math.PI / 6;
    this.restAngle = side === 'left' ? Math.PI / 6 : 5 * Math.PI / 6;
    this.activeAngle = side === 'left' ? -Math.PI / 6 : 7 * Math.PI / 6;
    this.angularVel = 0;
    this.isRising = false;
  }

  get tip() {
    return new Vec2(
      this.pivot.x + Math.cos(this.angle) * this.length,
      this.pivot.y + Math.sin(this.angle) * this.length
    );
  }

  activate() {
    this.isRising = true;
    emit('flipper-activate', { side: this.side });
  }

  deactivate() {
    this.isRising = false;
  }

  update() {
    const target = this.isRising ? this.activeAngle : this.restAngle;
    const speed = 0.35;
    const diff = target - this.angle;

    if (Math.abs(diff) > 0.01) {
      this.angularVel = Math.abs(diff) * 8;
      this.angle += diff * speed;
    } else {
      this.angle = target;
      this.angularVel = 0;
    }
  }

  draw(ctx) {
    const tip = this.tip;

    ctx.save();
    ctx.shadowColor = this.isRising ? '#39ff14' : '#00e5ff';
    ctx.shadowBlur = this.isRising ? 20 : 10;

    ctx.beginPath();
    ctx.moveTo(this.pivot.x, this.pivot.y);
    ctx.lineTo(tip.x, tip.y);
    ctx.lineWidth = this.thickness;
    ctx.lineCap = 'round';
    ctx.strokeStyle = this.isRising ? '#39ff14' : '#00e5ff';
    ctx.stroke();
    ctx.restore();

    // Pivot circle
    ctx.beginPath();
    ctx.arc(this.pivot.x, this.pivot.y, 5, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
  }
}

// ============================================================
//  Bumper
// ============================================================

export class Bumper {
  constructor(x, y, score = 100) {
    this.pos = new Vec2(x, y);
    this.radius = 18;
    this.score = score;
    this.hitTimer = 0;
  }

  hit() {
    this.hitTimer = 15;
    gameState.score += this.score * gameState.rankMultiplier;
    emit('score-change', { delta: this.score * gameState.rankMultiplier });
    emit('bumper-hit', { bumper: this });
  }

  update() {
    if (this.hitTimer > 0) this.hitTimer--;
  }

  draw(ctx) {
    ctx.save();

    const color = this.hitTimer > 0 ? '#ff0066' : '#ffaa00';
    const glow = this.hitTimer > 0 ? 25 : 12;

    ctx.shadowColor = color;
    ctx.shadowBlur = glow;

    // Outer ring
    ctx.beginPath();
    ctx.arc(this.pos.x, this.pos.y, this.radius, 0, Math.PI * 2);
    ctx.fillStyle = this.hitTimer > 0 ? '#ff3388' : '#cc7700';
    ctx.fill();

    // Inner circle
    ctx.beginPath();
    ctx.arc(this.pos.x, this.pos.y, this.radius * 0.6, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();

    // Score label
    ctx.fillStyle = '#000000';
    ctx.font = 'bold 11px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(this.score, this.pos.x, this.pos.y);

    ctx.restore();
  }
}

// ============================================================
//  Target (standing target / pop bumper)
// ============================================================

export class Target {
  constructor(x, y, score = 50) {
    this.pos = new Vec2(x, y);
    this.width = 12;
    this.height = 30;
    this.score = score;
    this.hitTimer = 0;
    this.active = true;
  }

  hit() {
    if (!this.active) return;
    this.hitTimer = 20;
    this.active = false;
    gameState.score += this.score * gameState.rankMultiplier;
    emit('score-change', { delta: this.score * gameState.rankMultiplier });
    emit('bumper-hit', { bumper: this });
  }

  reset() {
    this.active = true;
    this.hitTimer = 0;
  }

  update() {
    if (this.hitTimer > 0) this.hitTimer--;
    // Auto-reset after delay
    if (!this.active && this.hitTimer === 0) {
      this.reset();
    }
  }

  draw(ctx) {
    if (!this.active) return;

    ctx.save();

    const color = this.hitTimer > 0 ? '#ffffff' : '#ff00ff';
    ctx.shadowColor = color;
    ctx.shadowBlur = this.hitTimer > 0 ? 20 : 8;

    ctx.fillStyle = color;
    ctx.fillRect(
      this.pos.x - this.width / 2,
      this.pos.y - this.height / 2,
      this.width,
      this.height
    );

    ctx.restore();
  }
}

// ============================================================
//  Plunger (ball launcher)
// ============================================================

export class Plunger {
  constructor() {
    this.x = 425;
    this.y = 600;
    this.width = 15;
    this.height = 40;
    this.compression = 0;
    this.maxCompression = 60;
    this.isCharging = false;
    this.hasFired = false;
  }

  charge() {
    if (this.compression >= this.maxCompression) return;
    this.compression += 2;
    this.isCharging = true;
  }

  fire(ball) {
    if (this.compression === 0) return;
    this.isCharging = false;
    ball.active = true;
    ball.pos = new Vec2(this.x, this.y - 20);
        ball.vel = new Vec2(0, -(18 + this.compression * 1.0));
    this.compression = 0;
  }

  update() {
    if (!this.isCharging && this.compression > 0) {
      this.compression -= 0.2;
    }
  }

  draw(ctx) {
    ctx.save();
    ctx.shadowColor = this.isCharging ? '#ffaa00' : '#666666';
    ctx.shadowBlur = this.isCharging ? 15 : 5;

    // Base
    ctx.fillStyle = '#444444';
    ctx.fillRect(this.x - this.width / 2, this.y, this.width, this.height);

    // Spring compression indicator
    const springHeight = (this.compression / this.maxCompression) * this.height;
    ctx.fillStyle = this.isCharging ? '#ffaa00' : '#888888';
    ctx.fillRect(
      this.x - this.width / 2 + 2,
      this.y + this.height - springHeight,
      this.width - 4,
      springHeight
    );

    ctx.restore();
  }
}

// ============================================================
//  Wall (static boundary segments)
// ============================================================

export class Wall {
  constructor(segments) {
    this.segments = segments;
  }

  update() {
    // Static, nothing to update
  }

  draw(ctx) {
    ctx.save();
    ctx.shadowColor = '#00e5ff';
    ctx.shadowBlur = 8;

    for (const seg of this.segments) {
      ctx.beginPath();
      ctx.moveTo(seg.start.x, seg.start.y);
      ctx.lineTo(seg.end.x, seg.end.y);
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#00e5ff';
      ctx.stroke();
    }

    ctx.restore();
  }
}

// ============================================================
//  GameOverlay (Game Over / Ready text on canvas)
// ============================================================

export class GameOverlay {
  constructor() {
    this.visible = false;
    this.text = '';
    this.subText = '';
    this.pulse = 0;
  }

  show(text, subText = '') {
    this.visible = true;
    this.text = text;
    this.subText = subText;
  }

  hide() {
    this.visible = false;
  }

  update() {
    this.pulse += 0.05;
  }

  draw(ctx) {
    if (!this.visible) return;

    ctx.save();

    const glowIntensity = 20 + Math.sin(this.pulse) * 10;

    ctx.shadowColor = '#ff0066';
    ctx.shadowBlur = glowIntensity;
    ctx.fillStyle = '#ff0066';
    ctx.font = 'bold 48px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(this.text, 225, 300);

    if (this.subText) {
      ctx.shadowBlur = 15;
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 20px monospace';
      ctx.fillText(this.subText, 225, 360);
    }

    ctx.restore();
  }
}
