let soundEnabled = true;
let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (!soundEnabled || typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(
  freq: number,
  duration: number,
  type: OscillatorType = 'sine',
  delay = 0,
  volume = 0.08
): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const start = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);

  gain.gain.setValueAtTime(0.001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.001, start + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(start);
  osc.stop(start + duration + 0.02);
}

export function setSoundEnabled(enabled: boolean): void {
  soundEnabled = enabled;
}

export function isSoundEnabled(): boolean {
  return soundEnabled;
}

export function playClickSound(): void {
  playTone(540, 0.06, 'triangle', 0, 0.05);
}

export function playCorrectSound(): void {
  playTone(523.25, 0.12, 'triangle', 0, 0.09); // C5
  playTone(659.25, 0.16, 'triangle', 0.08, 0.09); // E5
  playTone(783.99, 0.2, 'sine', 0.16, 0.08); // G5
}

export function playWrongSound(): void {
  playTone(300, 0.14, 'sawtooth', 0, 0.045);
  playTone(230, 0.2, 'sawtooth', 0.1, 0.045);
}

export function playBuildSound(): void {
  playTone(392, 0.1, 'triangle', 0, 0.08);
  playTone(523.25, 0.12, 'triangle', 0.08, 0.08);
  playTone(659.25, 0.14, 'triangle', 0.16, 0.08);
  playTone(783.99, 0.24, 'sine', 0.24, 0.09);
}

export function playDiceSound(): void {
  playTone(320, 0.06, 'square', 0, 0.04);
  playTone(440, 0.06, 'square', 0.07, 0.04);
  playTone(580, 0.08, 'square', 0.14, 0.045);
  playTone(720, 0.15, 'triangle', 0.22, 0.07);
}

export function playCelebrationSound(): void {
  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((n, idx) => playTone(n, 0.22, 'triangle', idx * 0.09, 0.09));
}
