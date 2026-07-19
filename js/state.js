// Central game state — single source of truth to avoid circular imports.
// All modules import `gameState` by reference (mutable object).
// Built-in pub/sub event bus for decoupled communication.

const listeners = new Map();

export function emit(event, data) {
  const callbacks = listeners.get(event);
  if (callbacks) {
    for (const cb of callbacks) cb(data);
  }
}

export function on(event, callback) {
  if (!listeners.has(event)) listeners.set(event, []);
  listeners.get(event).push(callback);
}

// ---------- Game state ----------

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
  bonusMultiplier: 1, // 1x -> 2x -> 4x -> 10x from target bank
  outlaneLeft: false,
  outlaneRight: false,
};
