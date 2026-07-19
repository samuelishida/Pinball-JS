// Audio synthesis engine — Web Audio API, no external files.
// All sounds generated with OscillatorNode + GainNode for zero-dependency audio.

let audioContext = null;

/**
 * Initialize the AudioContext on first user gesture.
 * Browsers require a user interaction before creating an AudioContext.
 * Call this once from main.js on the first keypress or click.
 */
export function initAudio() {
  if (audioContext) return; // already initialized
  audioContext = new (window.AudioContext || window.webkitAudioContext)();
}

// ---------- helpers ----------

/** Create an oscillator + gain pair, play for a duration, then clean up. */
function playTone(freq, duration, type = 'sine', volume = 0.15) {
  if (!audioContext) return;
  const osc = audioContext.createOscillator();
  const gain = audioContext.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, audioContext.currentTime);
  gain.gain.setValueAtTime(volume, audioContext.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, audioContext.currentTime + duration / 1000);
  osc.connect(gain).connect(audioContext.destination);
  osc.start();
  osc.stop(audioContext.currentTime + duration / 1000);
}

/** Create a frequency sweep from startFreq to endFreq over a duration. */
function playSweep(startFreq, endFreq, duration, type = 'sine', volume = 0.15) {
  if (!audioContext) return;
  const osc = audioContext.createOscillator();
  const gain = audioContext.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(startFreq, audioContext.currentTime);
  osc.frequency.exponentialRampToValueAtTime(endFreq, audioContext.currentTime + duration / 1000);
  gain.gain.setValueAtTime(volume, audioContext.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, audioContext.currentTime + duration / 1000);
  osc.connect(gain).connect(audioContext.destination);
  osc.start();
  osc.stop(audioContext.currentTime + duration / 1000);
}

// ---------- sound effects ----------

/** Short high-frequency sine burst with rapid decay (~800Hz, 100ms). */
export function playBumperHit() {
  playTone(800, 100, 'sine', 0.2);
}

/** Low-frequency click for flipper activation (~200Hz, 50ms). */
export function playFlipperClick() {
  playTone(200, 50, 'triangle', 0.12);
}

/** Descending tone sweep for ball drain (600→200Hz over 500ms). */
export function playBallDrain() {
  playSweep(600, 200, 500, 'sine', 0.18);
}

/** Quick ascending blip for scoring (1200Hz, 30ms). */
export function playScoreBlip() {
  playTone(1200, 30, 'sine', 0.08);
}

/** Harsh buzz for tilt warning (square wave ~150Hz, 300ms). */
export function playTiltAlarm() {
  if (!audioContext) return;
  // Three short bursts for a "warning" feel
  for (let i = 0; i < 3; i++) {
    const t = audioContext.currentTime + i * 0.12;
    const osc = audioContext.createOscillator();
    const gain = audioContext.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(150, t);
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(0.12, t + 0.01);
    gain.gain.setValueAtTime(0.12, t + 0.08);
    gain.gain.linearRampToValueAtTime(0, t + 0.1);
    osc.connect(gain).connect(audioContext.destination);
    osc.start(t);
    osc.stop(t + 0.1);
  }
}

/** Ascending arpeggio C-E-G-C for mission complete (sine, 4 notes, 100ms apart). */
export function playMissionComplete() {
  if (!audioContext) return;
  const notes = [261.63, 329.63, 392.00, 523.25]; // C4, E4, G4, C5
  notes.forEach((freq, i) => {
    const t = audioContext.currentTime + i * 0.1;
    const osc = audioContext.createOscillator();
    const gain = audioContext.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, t);
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(0.15, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    osc.connect(gain).connect(audioContext.destination);
    osc.start(t);
    osc.stop(t + 0.2);
  });
}
