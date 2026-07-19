// UI helpers — DOM updates and canvas overlay rendering.
// All functions are idempotent and safe to call multiple times.

import { gameState } from './state.js';

// ---------- DOM update functions ----------

/** Update the score display with a zero-padded 7-digit string. */
export function updateScoreDisplay(score) {
  const el = document.getElementById('scoreDisplay');
  if (!el) return;
  el.textContent = String(score).padStart(7, '0');
}

/** Toggle .lit class on ball-dot elements based on remaining ball count. */
export function updateBallCount(balls) {
  const dots = document.querySelectorAll('.ball-dot');
  dots.forEach((dot, i) => {
    dot.classList.toggle('lit', i < balls);
  });
}

/** Append a timestamped line to the mission log. */
export function updateMissionLog(text) {
  const el = document.getElementById('missionLog');
  if (!el) return;
  const p = document.createElement('p');
  const time = new Date().toLocaleTimeString('en-US', { hour12: false });
  p.textContent = `> [${time}] ${text}`;
  el.appendChild(p);
  // Auto-scroll to bottom
  el.scrollTop = el.scrollHeight;
}

/** Update rank and multiplier displays. */
export function updateRankDisplay(rank, multiplier) {
  const rankEl = document.getElementById('rankDisplay');
  if (rankEl) rankEl.textContent = rank.toUpperCase();

  const multEl = document.getElementById('multiplierDisplay');
  if (multEl) multEl.textContent = `\u00d7${multiplier}`;
}

// ---------- canvas overlay functions ----------

/**
 * Draw a grid of lit/unlit bulbs on the canvas.
 * @param {CanvasRenderingContext2D} ctx
 * @param {boolean[][]} pattern - 2D array: true = lit, false = unlit
 */
export function drawLightGrid(ctx, pattern) {
  ctx.save();
  const bulbRadius = 4;
  const spacing = 16;
  const startX = 20;
  const startY = 20;

  for (let row = 0; row < pattern.length; row++) {
    for (let col = 0; col < pattern[row].length; col++) {
      const x = startX + col * spacing;
      const y = startY + row * spacing;
      ctx.beginPath();
      ctx.arc(x, y, bulbRadius, 0, Math.PI * 2);
      if (pattern[row][col]) {
        // Lit bulb — bright with glow
        ctx.fillStyle = '#ffdd44';
        ctx.shadowColor = '#ffdd44';
        ctx.shadowBlur = 8;
      } else {
        // Unlit bulb — dim
        ctx.fillStyle = '#332200';
        ctx.shadowBlur = 0;
      }
      ctx.fill();
    }
  }
  ctx.restore();
}

/**
 * Draw a full-screen game-over overlay on the canvas.
 * @param {CanvasRenderingContext2D} ctx
 */
export function showGameOver(ctx) {
  ctx.save();

  // Dark translucent backdrop
  ctx.fillStyle = 'rgba(0, 0, 0, 0.82)';
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);

  // "GAME OVER" title
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.font = 'bold 48px monospace';
  ctx.fillStyle = '#ff3344';
  ctx.shadowColor = '#ff3344';
  ctx.shadowBlur = 20;
  ctx.fillText('GAME OVER', ctx.canvas.width / 2, ctx.canvas.height / 2 - 100);

  // Final score
  ctx.shadowBlur = 0;
  ctx.font = '24px monospace';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(`FINAL SCORE`, ctx.canvas.width / 2, ctx.canvas.height / 2 - 30);

  ctx.font = 'bold 36px monospace';
  ctx.fillStyle = '#ffdd44';
  ctx.shadowColor = '#ffdd44';
  ctx.shadowBlur = 12;
  ctx.fillText(
    String(gameState.score).padStart(7, '0'),
    ctx.canvas.width / 2,
    ctx.canvas.height / 2 + 10
  );

  // Final rank
  ctx.shadowBlur = 0;
  ctx.font = '20px monospace';
  ctx.fillStyle = '#88ccff';
  ctx.fillText(
    `FINAL RANK: ${gameState.rank.toUpperCase()}`,
    ctx.canvas.width / 2,
    ctx.canvas.height / 2 + 60
  );

  // Restart prompt — pulsing feel via static draw
  ctx.font = '18px monospace';
  ctx.fillStyle = '#aaaaaa';
  ctx.fillText(
    'PRESS SPACE TO RESTART',
    ctx.canvas.width / 2,
    ctx.canvas.height / 2 + 130
  );

  ctx.restore();
}

/**
 * Draw a "Get Ready!" overlay on the canvas.
 * @param {CanvasRenderingContext2D} ctx
 */
export function showReady(ctx) {
  ctx.save();

  // Semi-transparent backdrop
  ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.font = 'bold 42px monospace';
  ctx.fillStyle = '#44ff88';
  ctx.shadowColor = '#44ff88';
  ctx.shadowBlur = 16;
  ctx.fillText(
    'GET READY!',
    ctx.canvas.width / 2,
    ctx.canvas.height / 2 - 20
  );

  ctx.shadowBlur = 0;
  ctx.font = '16px monospace';
  ctx.fillStyle = '#cccccc';
  ctx.fillText(
    'PRESS SPACE TO LAUNCH',
    ctx.canvas.width / 2,
    ctx.canvas.height / 2 + 30
  );

  ctx.restore();
}
