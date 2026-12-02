/**
 * Renders the game's own music (and sound effects) to a WAV, offline, for the
 * trailer: the game's AudioEngine is given an OfflineAudioContext behind a
 * clock we move ourselves, so it schedules every note as if it were playing.
 */
import { AudioEngine } from '../../src/engine/audio';
import { SONGS } from '../../src/audio/songs';
import { SFX } from '../../src/audio/sfx';

export interface Cue {
  /** Seconds from the start. */
  at: number;
  /** Switch to this song (null: silence). */
  song?: string | null;
  /** Play this sound effect. */
  sfx?: string;
}

/** Renders `seconds` of audio following the cues; returns a 16-bit stereo WAV as base64. */
export async function renderMusic(cues: Cue[], seconds: number, rate = 44100): Promise<string> {
  const off = new OfflineAudioContext(2, Math.ceil(seconds * rate), rate);
  let now = 0;
  const clock = new Proxy(off, {
    get(t, prop) {
      if (prop === 'currentTime') return now;
      if (prop === 'state') return 'running';
      if (prop === 'resume' || prop === 'suspend') return () => Promise.resolve();
      const v = Reflect.get(t, prop, t);
      return typeof v === 'function' ? v.bind(t) : v;
    },
  });
  const w = window as unknown as { AudioContext: unknown };
  const real = w.AudioContext;
  w.AudioContext = function () {
    return clock;
  };
  const engine = new AudioEngine(SONGS, SFX);
  engine.unlock();
  w.AudioContext = real;
  const priv = engine as unknown as { schedule(): void };
  const sorted = [...cues].sort((a, b) => a.at - b.at);
  for (let t = 0; t <= seconds; t += 0.02) {
    now = t;
    while (sorted.length && sorted[0].at <= t) {
      const c = sorted.shift()!;
      if (c.song !== undefined) engine.playMusic(c.song);
      if (c.sfx) engine.play(c.sfx);
    }
    priv.schedule();
  }
  const buf = await off.startRendering();
  // 16-bit PCM WAV.
  const ch = [buf.getChannelData(0), buf.getChannelData(1)];
  const n = buf.length;
  const bytes = new DataView(new ArrayBuffer(44 + n * 4));
  const str = (o: number, s: string): void => [...s].forEach((c, i) => bytes.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF');
  bytes.setUint32(4, 36 + n * 4, true);
  str(8, 'WAVEfmt ');
  bytes.setUint32(16, 16, true);
  bytes.setUint16(20, 1, true);
  bytes.setUint16(22, 2, true);
  bytes.setUint32(24, rate, true);
  bytes.setUint32(28, rate * 4, true);
  bytes.setUint16(32, 4, true);
  bytes.setUint16(34, 16, true);
  str(36, 'data');
  bytes.setUint32(40, n * 4, true);
  for (let i = 0; i < n; i++) {
    for (let c = 0; c < 2; c++) bytes.setInt16(44 + i * 4 + c * 2, Math.max(-1, Math.min(1, ch[c][i])) * 32767, true);
  }
  let bin = '';
  const u8 = new Uint8Array(bytes.buffer);
  for (let i = 0; i < u8.length; i += 0x8000) bin += String.fromCharCode(...u8.subarray(i, i + 0x8000));
  return btoa(bin);
}

(window as unknown as { trailerMusic: unknown }).trailerMusic = { renderMusic };
