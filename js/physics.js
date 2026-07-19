// Custom 2D physics engine for Pinball: Space Cadet.
// All collisions resolved with impulse-based reflection + repositioning.
// Physics step is called 6× per frame (sub-stepping) for stability.

import { emit } from './state.js';

// ============================================================
//  Vec2 — primary geometry primitive
// ============================================================

export class Vec2 {
  constructor(x = 0, y = 0) {
    this.x = x;
    this.y = y;
  }

  add(v) { return new Vec2(this.x + v.x, this.y + v.y); }
  sub(v) { return new Vec2(this.x - v.x, this.y - v.y); }
  mul(s) { return new Vec2(this.x * s, this.y * s); }

  dot(v) { return this.x * v.x + this.y * v.y; }
  length() { return Math.sqrt(this.x * this.x + this.y * this.y); }

  normalize() {
    const len = this.length();
    return len === 0 ? new Vec2(0, 0) : new Vec2(this.x / len, this.y / len);
  }

  // Reflect a vector off a surface normal
  reflect(normal) {
    const d = this.dot(normal);
    return this.sub(normal.mul(2 * d));
  }

  // Static helpers
  static dist(a, b) { return a.sub(b).length(); }
  static lerp(a, b, t) { return a.mul(1 - t).add(b.mul(t)); }
}

// ============================================================
//  Constants (exported so they can be tuned at runtime)
// ============================================================

export const GRAVITY = 0.4;
export const FRICTION = 0.995;
export const MAX_SPEED = 28;
export const BUMPER_BOUNCE = 1.6;

// ============================================================
//  Wall geometry — pinball playfield boundaries
// ============================================================

const wallSegments = [
  { start: new Vec2(80, 50),   end: new Vec2(120, 30) },
  { start: new Vec2(120, 30),  end: new Vec2(180, 25) },
  { start: new Vec2(180, 25),  end: new Vec2(270, 25) },
  { start: new Vec2(270, 25),  end: new Vec2(330, 30) },
  { start: new Vec2(330, 30),  end: new Vec2(370, 50) },
  { start: new Vec2(80, 50),   end: new Vec2(50, 200) },
  { start: new Vec2(50, 200),  end: new Vec2(60, 400) },
  { start: new Vec2(60, 400),  end: new Vec2(80, 550) },
  { start: new Vec2(80, 550),  end: new Vec2(120, 650) },
  { start: new Vec2(120, 650), end: new Vec2(100, 720) },
  { start: new Vec2(100, 720), end: new Vec2(150, 740) },
  { start: new Vec2(370, 50),  end: new Vec2(400, 200) },
  { start: new Vec2(400, 200), end: new Vec2(400, 600) },
  { start: new Vec2(400, 600), end: new Vec2(370, 650) },
  { start: new Vec2(370, 650), end: new Vec2(330, 720) },
  { start: new Vec2(330, 720), end: new Vec2(280, 740) },
  { start: new Vec2(450, 50),  end: new Vec2(450, 700) },
  { start: new Vec2(450, 50),  end: new Vec2(370, 50) },
  { start: new Vec2(450, 700), end: new Vec2(420, 720) },
];

// ============================================================
//  Core physics helpers
// ============================================================

export function applyGravity(ball, dt) {
  ball.vel.y += GRAVITY * dt;
}

export function applyFriction(ball) {
  ball.vel = ball.vel.mul(FRICTION);
}

// ============================================================
//  Collision: circle-vs-circle (bumper bounce)
// ============================================================

export function collideCircleCircle(ball, bumper) {
  const delta = ball.pos.sub(bumper.pos);
  const dist = delta.length();
  const minDist = ball.radius + bumper.radius;

  if (dist < minDist && dist > 0) {
    // Outward normal from bumper center to ball center
    const normal = delta.normalize();

    // Push ball out so circles no longer overlap
    const overlap = minDist - dist;
    ball.pos = ball.pos.add(normal.mul(overlap));

    // Reflect velocity and apply bumper bounce multiplier for extra "kick"
    ball.vel = ball.vel.reflect(normal).mul(BUMPER_BOUNCE);

    return true;
  }
  return false;
}

// ============================================================
//  Collision: circle-vs-line-segment (wall bounce)
// ============================================================

export function collideCircleLine(ball, lineStart, lineEnd) {
  // Vector from line start to end
  const lineVec = lineEnd.sub(lineStart);
  const lineLen = lineVec.length();

  if (lineLen === 0) return false; // degenerate segment

  // Project ball center onto the line, clamped to segment endpoints
  const toBall = ball.pos.sub(lineStart);
  let t = toBall.dot(lineVec) / (lineLen * lineLen);
  t = Math.max(0, Math.min(1, t));

  // Closest point on the segment to the ball center
  const closest = lineStart.add(lineVec.mul(t));
  const delta = ball.pos.sub(closest);
  const dist = delta.length();

  if (dist < ball.radius && dist > 0) {
    const normal = delta.normalize();

    // Push ball out of the wall
    const overlap = ball.radius - dist;
    ball.pos = ball.pos.add(normal.mul(overlap));

    // Reflect velocity off the wall normal
    ball.vel = ball.vel.reflect(normal);

    return true;
  }
  return false;
}

// ============================================================
//  Collision: circle-vs-flipper (adds angular impulse when rising)
// ============================================================

export function collideFlipper(ball, flipper) {
  // Treat the flipper as a line segment from pivot to tip
  const lineEnd = flipper.tip;

  const lineVec = lineEnd.sub(flipper.pivot);
  const lineLen = lineVec.length();

  if (lineLen === 0) return false;

  const toBall = ball.pos.sub(flipper.pivot);
  let t = toBall.dot(lineVec) / (lineLen * lineLen);
  t = Math.max(0, Math.min(1, t));

  const closest = flipper.pivot.add(lineVec.mul(t));
  const delta = ball.pos.sub(closest);
  const dist = delta.length();

  // Effective radius = ball radius + half flipper thickness
  const effectiveRadius = ball.radius + (flipper.thickness || 10) / 2;

  if (dist < effectiveRadius && dist > 0) {
    const normal = delta.normalize();

    // Push ball out
    const overlap = effectiveRadius - dist;
    ball.pos = ball.pos.add(normal.mul(overlap));

    // Reflect velocity off the flipper surface
    let newVel = ball.vel.reflect(normal);

    // If flipper is currently rising (angular velocity > 0),
    // add an upward impulse proportional to the angular speed.
    if (flipper.angularVel && flipper.angularVel > 0) {
      const impulse = Math.min(flipper.angularVel * 2.5, 12);
      newVel = newVel.add(normal.mul(impulse));
    }

    ball.vel = newVel;
    return true;
  }
  return false;
}

// ============================================================
//  Drain & outlane detection
// ============================================================

export function detectBallDrain(ball) {
  return ball.pos.y > 740 && ball.pos.x > 150 && ball.pos.x < 300;
}

export function detectOutlane(ball) {
  if (ball.pos.x < 120 && ball.pos.y > 600) return 'left';
  if (ball.pos.x > 330 && ball.pos.y > 600) return 'right';
  return null;
}

// ============================================================
//  Speed clamp
// ============================================================

export function clampSpeed(ball, maxSpeed) {
  const speed = ball.vel.length();
  if (speed > maxSpeed) {
    ball.vel = ball.vel.normalize().mul(maxSpeed);
  }
}

// ============================================================
//  Master physics step — called 6× per frame
// ============================================================

export function updatePhysics(ball, entities, dt) {
  // 1. Apply gravity
  applyGravity(ball, dt);

  // 2. Apply friction (slight air resistance each sub-step)
  applyFriction(ball);

  // 3. Collide against all bumpers (circle-circle)
  if (entities.bumpers) {
    for (const bumper of entities.bumpers) {
      if (collideCircleCircle(ball, bumper)) {
        emit('bumper-hit', { bumper });
      }
    }
  }

  // 4. Collide against all flippers (circle-line with angular impulse)
  if (entities.flippers) {
    for (const flipper of entities.flippers) {
      collideFlipper(ball, flipper);
    }
  }

  // 5. Collide against every wall segment (circle-line)
  for (const seg of wallSegments) {
    collideCircleLine(ball, seg.start, seg.end);
  }

  // 6. Extra safety walls — floor and right boundary to prevent escape
  collideCircleLine(ball, new Vec2(150, 740), new Vec2(300, 740));
  collideCircleLine(ball, new Vec2(450, 0), new Vec2(450, 750));

  // 7. Clamp to max speed (prevents tunneling at high velocities)
  clampSpeed(ball, MAX_SPEED);
}
