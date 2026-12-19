/** Retro SFX + music (Web Audio API). Some tracks are MP3 files in assets/music, the rest are synthesized. */
import { BASS, DRUMS, MUSIC } from "./MusicTracks.js";

const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

const NOTE_INDEX = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** "C#5" -> MIDI number. */
export function noteToMidi(name) {
  const m = /^([A-G])([#b]?)(-?\d)$/.exec(name);
  if (!m) return null;
  const acc = m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0;
  return 12 * (Number(m[3]) + 1) + NOTE_INDEX[m[1]] + acc;
}

/** "Bb" / "C#m" -> { root (MIDI, octave 2), minor } */
export function parseChord(name) {
  const m = /^([A-G])([#b]?)(m?)$/.exec(name);
  if (!m) return null;
  const acc = m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0;
  return { root: 36 + NOTE_INDEX[m[1]] + acc, minor: m[3] === "m" };
}

/** Bars of "NOTE:steps" tokens -> { events: [{ step, midi, len }], steps } */
export function compileLead(bars) {
  const events = [];
  let step = 0;
  for (const bar of bars) {
    for (const token of bar.trim().split(/\s+/)) {
      const [note, lenText] = token.split(":");
      const len = Number(lenText);
      if (note !== ".") events.push({ step, midi: noteToMidi(note), len });
      step += len;
    }
  }
  return { events, steps: step };
}

function compileTrack(track) {
  const lead = compileLead(track.lead);
  const leadAt = new Map(lead.events.map((e) => [e.step, e]));
  return {
    ...track,
    loop: track.loop !== false,
    steps: track.chords.length * 16,
    leadAt,
    chordList: track.chords.map(parseChord),
    drumKit: DRUMS[track.drums] || DRUMS.none,
    bassPattern: BASS[track.bass] || BASS.pop,
  };
}

const COMPILED = Object.fromEntries(Object.entries(MUSIC).map(([k, t]) => [k, compileTrack(t)]));

let sharedAudio = null;

/** Recorded sound effects in assets/sfx (WAV). Each one falls back to a chiptune beep until it has loaded. */
const SAMPLES = [
  "aura_release", "aura_loop", "power_down", "homing", "air_dash", "shock",
  "tails_fly", "glide", "punch", "break", "grab", "enemy_hit", "boss_hit", "teleport",
  // Kamehameha (DBZ folder: kame_charge.wav, kamehameha_fire.wav).
  "kame_charge", "kame_fire",
  // Tails throwing his friends (DBZ folder: throw.wav).
  "throw",
  // Optional: drop a recorded scream in assets/sfx/scream.wav and it replaces the synthesized one.
  "scream", "power_roar",
];

/** Tracks played from a recorded file instead of the chiptune score. A file that fails to load falls back to the score. */
export const MUSIC_FILES = {
  title: "assets/music/Homescreen.mp3",
  act1: "assets/music/Level.mp3",
  act2: "assets/music/Level.mp3",
  act3: "assets/music/Level.mp3",
};

export function getAudio(volume = 0.5) {
  if (!sharedAudio) sharedAudio = new AudioManager(volume);
  else sharedAudio.setVolume(volume);
  return sharedAudio;
}

export class AudioManager {
  constructor(volume = 0.5) {
    this.volume = volume;
    this.ctx = null;
    this.musicEnabled = true;
    this.trackName = null;
    this.track = null;
    this.step = 0;
    this.nextTime = 0;
    this.timer = null;
    this.afterJingle = null;
    this.unlockBound = false;
    this.samples = {};
    this.samplesLoading = false;
    this.loops = {};
    this.musicFiles = {}; // url -> AudioBuffer | Promise | "failed"
    this.fileSource = null; // { url, src, g }
    this.bindUnlock();
  }

  bindUnlock() {
    if (this.unlockBound || typeof window === "undefined") return;
    this.unlockBound = true;
    // iPhone / iPad: play through the speaker even when the silent switch is on (Safari 17+).
    try {
      if (typeof navigator !== "undefined" && navigator.audioSession) navigator.audioSession.type = "playback";
    } catch { /* older Safari: no audio session API */ }
    // Browsers keep audio muted until the first touch, click or key press ("autoplay" rule).
    // The title music is already queued: the very first gesture of any kind starts it.
    // On iPad a finger press only counts when it is lifted (touchend / pointerup), so all of them are listened to.
    const unlock = () => {
      const ctx = this.ensure();
      if (!ctx || !this.musicEnabled || !this.trackName) return;
      if (this.fileUrl()) { if (!this.fileSource) this.playFile(); }
      else if (this.track && !this.timer) this.startLoop();
    };
    for (const type of ["pointerdown", "pointerup", "touchstart", "touchend", "mousedown", "click", "keydown"]) {
      window.addEventListener(type, unlock, { passive: true, capture: true });
    }
    // A hidden tab (the game open twice, or left in the background) goes silent, so two copies never overlap.
    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", () => {
        if (!this.ctx) return;
        if (document.hidden) this.ctx.suspend().catch(() => {});
        else this.ctx.resume().catch(() => {});
      });
    }
  }

  /** True once the browser lets the game make sound (after the first touch, click or key press). */
  get unlocked() {
    return !!this.ctx && this.ctx.state === "running";
  }

  /**
   * Called as soon as the title screen shows: creates the audio engine and starts loading the music,
   * so it plays at once if the browser allows it, or at the very first touch / key otherwise.
   */
  warmUp() {
    if (typeof window === "undefined") return;
    this.ensure();
  }

  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      this.buildMixer();
      this.loadSamples();
      this.loadMusicFiles();
    }
    if (this.ctx.state === "suspended" && !(typeof document !== "undefined" && document.hidden)) this.ctx.resume().catch(() => {});
    return this.ctx;
  }

  /** music -> (lead echo) -> compressor -> out; sfx -> out. */
  buildMixer() {
    const c = this.ctx;
    this.comp = c.createDynamicsCompressor();
    this.comp.threshold.value = -14;
    this.comp.ratio.value = 4;
    this.comp.connect(c.destination);
    this.musicBus = c.createGain();
    this.musicBus.connect(this.comp);
    this.sfxBus = c.createGain();
    this.sfxBus.connect(this.comp);
    // Short echo on the lead for a fuller, "16-bit" sound.
    this.echo = c.createDelay(1);
    this.echoFeedback = c.createGain();
    this.echoFeedback.gain.value = 0.28;
    this.echoOut = c.createGain();
    this.echoOut.gain.value = 0.35;
    this.echo.connect(this.echoFeedback).connect(this.echo);
    this.echo.connect(this.echoOut).connect(this.musicBus);
    // 25 % pulse wave for the lead.
    const n = 32;
    const real = new Float32Array(n);
    const imag = new Float32Array(n);
    for (let k = 1; k < n; k++) imag[k] = (2 / (k * Math.PI)) * Math.sin(k * Math.PI * 0.25);
    this.pulse = c.createPeriodicWave(real, imag);
    const noiseLen = c.sampleRate;
    this.noiseBuf = c.createBuffer(1, noiseLen, c.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < noiseLen; i++) d[i] = Math.random() * 2 - 1;
    this.applyVolume();
  }

  setVolume(v) {
    this.volume = v;
    this.applyVolume();
  }

  applyVolume() {
    if (!this.musicBus) return;
    this.musicBus.gain.value = this.musicEnabled ? this.volume * 0.9 : 0;
    this.sfxBus.gain.value = this.volume;
  }

  // ---------- music ----------

  startMusic(name = "title") {
    if (!COMPILED[name]) name = "title";
    if (this.trackName === name && (this.timer || this.fileSource)) return;
    this.trackName = name;
    this.track = COMPILED[name];
    this.step = 0;
    this.afterJingle = null;
    if (!this.musicEnabled) return;
    const ctx = this.ensure();
    if (!ctx) return;
    if (this.fileUrl()) {
      // Acts 1 to 3 share one file: keep it running instead of restarting it.
      if (this.fileSource && this.fileSource.url === this.fileUrl()) return;
      this.stopMusic();
      this.playFile();
      return;
    }
    this.stopMusic();
    this.nextTime = ctx.currentTime + 0.06;
    this.startLoop();
  }

  /** URL of the recorded file for the current track, or null when it is synthesized (or the file failed). */
  fileUrl(name = this.trackName) {
    const url = MUSIC_FILES[name];
    return url && this.musicFiles[url] !== "failed" ? url : null;
  }

  loadMusicFiles() {
    if (typeof fetch === "undefined") return;
    for (const url of new Set(Object.values(MUSIC_FILES))) this.loadMusicFile(url);
  }

  loadMusicFile(url) {
    if (this.musicFiles[url]) return this.musicFiles[url];
    const p = fetch(url)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(r.status)))
      .then((buf) => this.ctx.decodeAudioData(buf))
      .then((audio) => { this.musicFiles[url] = audio; return audio; })
      .catch(() => { this.musicFiles[url] = "failed"; return null; });
    this.musicFiles[url] = p;
    return p;
  }

  /** Loops the current track's file on the music bus (waits for it to decode the first time). */
  playFile() {
    const url = this.fileUrl();
    const ctx = this.ctx;
    if (!url || !ctx) return;
    const entry = this.musicFiles[url] || this.loadMusicFile(url);
    if (entry instanceof Promise) {
      const name = this.trackName;
      entry.then(() => {
        if (this.trackName !== name || !this.musicEnabled || this.fileSource) return;
        if (this.fileUrl()) this.playFile();
        else { this.nextTime = this.ctx.currentTime + 0.06; this.startLoop(); } // file failed: chiptune instead
      });
      return;
    }
    this.stopFile(0.05); // never two files at once
    const src = ctx.createBufferSource();
    src.buffer = entry;
    src.loop = true;
    const g = ctx.createGain();
    const t = ctx.currentTime;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.8, t + 0.4);
    src.connect(g).connect(this.musicBus);
    src.start(t);
    this.fileSource = { url, src, g };
  }

  stopFile(fade = 0.25) {
    const f = this.fileSource;
    if (!f) return;
    this.fileSource = null;
    const t = this.ctx.currentTime;
    f.g.gain.cancelScheduledValues(t);
    f.g.gain.setValueAtTime(Math.max(0.0001, f.g.gain.value), t);
    f.g.gain.exponentialRampToValueAtTime(0.0001, t + fade);
    f.src.stop(t + fade + 0.02);
  }

  /** One-shot tune (act clear), then come back to `thenTrack` or stay silent. */
  playJingle(name, thenTrack = null) {
    this.startMusic(name);
    this.afterJingle = thenTrack;
  }

  startLoop() {
    if (this.timer) clearInterval(this.timer);
    if (!this.ctx) return;
    if (this.nextTime < this.ctx.currentTime) this.nextTime = this.ctx.currentTime + 0.06;
    // Look-ahead scheduler: timers are jittery, so notes are booked slightly ahead on the audio clock.
    this.timer = setInterval(() => this.schedule(), 25);
  }

  stopMusic() {
    this.stopFile();
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  setMusicEnabled(on) {
    this.musicEnabled = !!on;
    this.applyVolume();
    if (!this.musicEnabled) this.stopMusic();
    else if (this.trackName) {
      const name = this.trackName;
      this.trackName = null;
      this.startMusic(name);
    }
  }

  schedule() {
    const c = this.ctx;
    const t = this.track;
    if (!c || !t || c.state !== "running") return;
    const stepDur = 60 / t.bpm / 4;
    while (this.nextTime < c.currentTime + 0.12) {
      if (this.step >= t.steps) {
        if (t.loop) this.step = 0;
        else {
          this.stopMusic();
          const next = this.afterJingle;
          this.afterJingle = null;
          this.trackName = null;
          if (next) this.startMusic(next);
          return;
        }
      }
      this.playStep(t, this.step, this.nextTime, stepDur);
      this.step += 1;
      this.nextTime += stepDur;
    }
  }

  playStep(t, step, time, stepDur) {
    const bar = Math.floor(step / 16);
    const s = step % 16;
    const chord = t.chordList[bar % t.chordList.length];
    const lead = t.leadAt.get(step);
    if (lead && lead.midi) this.leadNote(lead.midi, time, lead.len * stepDur);
    if (chord) {
      const b = t.bassPattern[s];
      if (b && b !== ".") {
        const midi = chord.root + 12 + (b === "o" ? 12 : b === "f" ? 7 : 0);
        this.bassNote(midi, time, stepDur * 1.7);
      }
      if (t.arp) {
        const tones = [0, chord.minor ? 3 : 4, 7, 12];
        this.arpNote(chord.root + 36 + tones[s % 4], time, stepDur * 0.9);
      }
    }
    const kit = t.drumKit;
    if (kit.kick[s] === "x") this.kick(time);
    if (kit.snare[s] === "x") this.snare(time);
    if (kit.hat[s] === "x") this.hat(time, s % 4 === 2 ? 0.05 : 0.03);
  }

  leadNote(midi, time, dur) {
    const c = this.ctx;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.setPeriodicWave(this.pulse);
    osc.frequency.setValueAtTime(mtof(midi), time);
    if (dur > 0.3) {
      // Gentle vibrato on long notes.
      const lfo = c.createOscillator();
      const depth = c.createGain();
      lfo.frequency.value = 5.5;
      depth.gain.setValueAtTime(0, time);
      depth.gain.linearRampToValueAtTime(mtof(midi) * 0.012, time + 0.25);
      lfo.connect(depth).connect(osc.frequency);
      lfo.start(time);
      lfo.stop(time + dur + 0.05);
    }
    const peak = 0.11;
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(peak, time + 0.008);
    g.gain.setValueAtTime(peak * 0.8, time + Math.max(0.02, dur * 0.85));
    g.gain.exponentialRampToValueAtTime(0.0005, time + dur + 0.04);
    osc.connect(g);
    g.connect(this.musicBus);
    g.connect(this.echo);
    this.echo.delayTime.setValueAtTime((60 / this.track.bpm) * 0.75, time);
    osc.start(time);
    osc.stop(time + dur + 0.06);
  }

  bassNote(midi, time, dur) {
    const c = this.ctx;
    const osc = c.createOscillator();
    const lp = c.createBiquadFilter();
    const g = c.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(mtof(midi), time);
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(1200, time);
    lp.frequency.exponentialRampToValueAtTime(300, time + dur);
    g.gain.setValueAtTime(0.16, time);
    g.gain.exponentialRampToValueAtTime(0.001, time + dur);
    osc.connect(lp).connect(g).connect(this.musicBus);
    osc.start(time);
    osc.stop(time + dur + 0.02);
  }

  arpNote(midi, time, dur) {
    const c = this.ctx;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = "square";
    osc.frequency.setValueAtTime(mtof(midi), time);
    g.gain.setValueAtTime(0.022, time);
    g.gain.exponentialRampToValueAtTime(0.0005, time + dur);
    osc.connect(g).connect(this.musicBus);
    osc.start(time);
    osc.stop(time + dur + 0.02);
  }

  kick(time) {
    const c = this.ctx;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(150, time);
    osc.frequency.exponentialRampToValueAtTime(40, time + 0.09);
    g.gain.setValueAtTime(0.38, time);
    g.gain.exponentialRampToValueAtTime(0.001, time + 0.11);
    osc.connect(g).connect(this.musicBus);
    osc.start(time);
    osc.stop(time + 0.12);
  }

  noiseHit(time, dur, gain, filterType, freq) {
    const c = this.ctx;
    const src = c.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = c.createBiquadFilter();
    f.type = filterType;
    f.frequency.value = freq;
    const g = c.createGain();
    g.gain.setValueAtTime(gain, time);
    g.gain.exponentialRampToValueAtTime(0.001, time + dur);
    src.connect(f).connect(g).connect(this.musicBus);
    src.start(time, Math.random() * 0.5);
    src.stop(time + dur + 0.02);
  }

  snare(time) {
    this.noiseHit(time, 0.12, 0.2, "bandpass", 1800);
    const c = this.ctx;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(220, time);
    g.gain.setValueAtTime(0.12, time);
    g.gain.exponentialRampToValueAtTime(0.001, time + 0.07);
    osc.connect(g).connect(this.musicBus);
    osc.start(time);
    osc.stop(time + 0.08);
  }

  hat(time, gain) {
    this.noiseHit(time, 0.035, gain, "highpass", 7000);
  }

  // ---------- sound effects ----------

  tone({ freq = 440, dur = 0.08, type = "square", slide = 0, gain = 0.2 }) {
    const ctx = this.ensure();
    if (!ctx || this.volume <= 0) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t + dur);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g).connect(this.sfxBus);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  noise(dur = 0.1, gain = 0.15) {
    const ctx = this.ensure();
    if (!ctx || this.volume <= 0) return;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(g).connect(this.sfxBus);
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.02);
  }

  loadSamples() {
    if (this.samplesLoading || typeof fetch === "undefined") return;
    this.samplesLoading = true;
    for (const name of SAMPLES) {
      fetch(`assets/sfx/${name}.wav`)
        .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(r.status)))
        .then((buf) => this.ctx.decodeAudioData(buf))
        .then((audio) => { this.samples[name] = audio; })
        .catch(() => {});
    }
  }

  /** Plays a recorded effect. Returns false when it has not loaded yet (caller can beep instead). */
  sample(name, { gain = 0.6, rate = 1 } = {}) {
    const ctx = this.ensure();
    const buf = this.samples[name];
    if (!ctx || !buf) return false;
    if (this.volume <= 0) return true;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate;
    const g = ctx.createGain();
    g.gain.value = gain;
    src.connect(g).connect(this.sfxBus);
    src.start();
    return true;
  }

  /** Starts a looping effect under an id (one per player). Silence at both ends is skipped so it loops cleanly. */
  startSampleLoop(id, name, gain = 0.4, fadeIn = 0.25) {
    const ctx = this.ensure();
    const buf = this.samples[name];
    if (!ctx || !buf || this.loops[id]) return false;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const [a, b] = audibleRange(buf);
    src.loopStart = a;
    src.loopEnd = b;
    const g = ctx.createGain();
    const t = ctx.currentTime;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + fadeIn);
    src.connect(g).connect(this.sfxBus);
    src.start(t, a);
    this.loops[id] = { src, g };
    return true;
  }

  stopSampleLoop(id, fade = 0.3) {
    const l = this.loops[id];
    if (!l) return;
    delete this.loops[id];
    const t = this.ctx.currentTime;
    l.g.gain.cancelScheduledValues(t);
    l.g.gain.setValueAtTime(Math.max(0.0001, l.g.gain.value), t);
    l.g.gain.exponentialRampToValueAtTime(0.0001, t + fade);
    l.src.stop(t + fade + 0.02);
  }

  stopAllLoops(fade = 0.15) {
    for (const id of Object.keys(this.loops)) this.stopSampleLoop(id, fade);
    for (const id of Object.keys(this.screams || {})) this.screamStop(id, fade);
  }

  /** Yellow aura (speed or Super Sonic): release burst, then the fluxing loop while it lasts. */
  auraStart(id) {
    if (!this.sample("aura_release", { gain: 0.35 })) this.transform();
    this.startSampleLoop(id, "aura_loop", 0.4, 0.35);
  }

  /** Keeps the loop going if it was not loaded yet when the aura started. */
  auraHold(id) {
    if (!this.loops[id]) this.startSampleLoop(id, "aura_loop", 0.4, 0.35);
  }

  auraStop(id) { this.stopSampleLoop(id, 0.3); }

  /**
   * Power-up sound while the Super Saiyan aura charges: the "aura huge energy release" roar from the
   * DBZ folder (assets/sfx/power_roar.wav), plus assets/sfx/scream.wav if a recorded scream is added.
   * screamStop() fades it out.
   */
  screamStart(id) {
    const ctx = this.ensure();
    if (!ctx || this.screams?.[id]) return;
    this.screams = this.screams || {};
    const out = ctx.createGain();
    out.connect(this.sfxBus);
    const nodes = [];
    for (const [name, gain] of [["power_roar", 0.9], ["scream", 0.8]]) {
      if (!this.samples[name]) continue;
      const src = ctx.createBufferSource();
      src.buffer = this.samples[name];
      const g = ctx.createGain();
      g.gain.value = gain;
      src.connect(g).connect(out);
      src.start();
      nodes.push(src);
    }
    if (!nodes.length) { out.disconnect(); return; }
    this.screams[id] = { out, nodes };
  }

  screamStop(id, fade = 0.35) {
    const s = this.screams?.[id];
    if (!s) return;
    delete this.screams[id];
    const t = this.ctx.currentTime;
    s.out.gain.cancelScheduledValues(t);
    s.out.gain.setValueAtTime(Math.max(0.0001, s.out.gain.value), t);
    s.out.gain.exponentialRampToValueAtTime(0.0001, t + fade);
    for (const n of s.nodes) { try { n.stop(t + fade + 0.05); } catch { /* already stopped */ } }
  }

  superOff() { if (!this.sample("power_down", { gain: 0.6 })) this.spindash(0.2); }
  airDash() { if (!this.sample("air_dash", { gain: 0.45, rate: 1.15 })) this.spindash(0.7); }
  tailsFly() { if (!this.sample("tails_fly", { gain: 0.45 })) this.fly(); }
  glide() { if (!this.sample("glide", { gain: 0.35 })) this.fly(); }
  tailsThrow() { if (!this.sample("throw", { gain: 0.8 })) this.spring(); }
  knucklesPunch() { if (!this.sample("punch", { gain: 0.6 })) this.punch(); }
  breakBlock() { if (!this.sample("break", { gain: 0.6 })) this.punch(); }

  ring() { this.tone({ freq: 1320, dur: 0.05, gain: 0.1 }); setTimeout(() => this.tone({ freq: 1760, dur: 0.09, gain: 0.1 }), 45); }
  jump() { this.tone({ freq: 420, dur: 0.09, slide: 180, type: "square", gain: 0.12 }); }
  hurt() { this.tone({ freq: 180, dur: 0.18, slide: -100, type: "sawtooth", gain: 0.16 }); }
  spring() { this.tone({ freq: 300, dur: 0.12, slide: 500, gain: 0.14 }); }
  destroy() {
    if (this.sample("enemy_hit", { gain: 0.55 })) return;
    this.noise(0.12, 0.18); this.tone({ freq: 200, dur: 0.1, slide: -120, type: "square", gain: 0.08 }); }
  spindash(charge) { this.tone({ freq: 180 + charge * 420, dur: 0.06, slide: 120, type: "square", gain: 0.08 }); }
  checkpoint() { this.tone({ freq: 523, dur: 0.1, gain: 0.12 }); setTimeout(() => this.tone({ freq: 784, dur: 0.12, gain: 0.12 }), 90); }
  boss() {
    if (this.sample("boss_hit", { gain: 0.7 })) return;
    this.tone({ freq: 90, dur: 0.2, slide: -40, type: "sawtooth", gain: 0.18 }); }
  life() { this.tone({ freq: 660, dur: 0.1, gain: 0.12 }); setTimeout(() => this.tone({ freq: 880, dur: 0.14, gain: 0.12 }), 100); }
  fly() { this.tone({ freq: 520, dur: 0.07, type: "triangle", gain: 0.08 }); }
  homing() {
    if (this.sample("homing", { gain: 0.5 })) return;
    this.tone({ freq: 640, dur: 0.08, slide: 200, gain: 0.1 }); }
  punch() { this.noise(0.06, 0.16); }
  shock() {
    if (this.sample("shock", { gain: 0.6 })) return;
    this.tone({ freq: 160, dur: 0.22, slide: -110, type: "sawtooth", gain: 0.16 }); this.noise(0.14, 0.14); }
  grab() {
    if (this.sample("grab", { gain: 0.6 })) return;
    this.tone({ freq: 240, dur: 0.05, type: "square", gain: 0.08 }); }
  /** Sonic's teleport (instant transmission). */
  teleport() {
    if (this.sample("teleport", { gain: 0.65 })) return;
    this.tone({ freq: 1400, dur: 0.08, slide: -900, type: "square", gain: 0.1 });
  }
  /** Tails' tornado starting: a rising whoosh. */
  tornado() {
    if (this.sample("air_dash", { gain: 0.35, rate: 0.8 })) return;
    this.tone({ freq: 300, dur: 0.25, slide: 500, type: "triangle", gain: 0.1 });
    this.noise(0.2, 0.08);
  }
  /** Knuckles' earthquake: deep thump and rumble. */
  quake() {
    this.tone({ freq: 110, dur: 0.35, slide: -70, type: "sawtooth", gain: 0.2 });
    this.noise(0.3, 0.2);
    if (!this.sample("shock", { gain: 0.5, rate: 0.7 })) this.tone({ freq: 60, dur: 0.3, type: "sine", gain: 0.25 });
  }
  /** Earthquake rumble (Sonic holding F): level 0 = faint, 1 = loud and deep. */
  rumble(level = 0.5) {
    this.tone({ freq: 70 - 25 * level, dur: 0.4, slide: -20, type: "sawtooth", gain: 0.03 + 0.11 * level });
    this.noise(0.3, 0.02 + 0.1 * level);
  }
  /**
   * Sonic's lightning punch (E): an electric discharge, not a whoosh.
   * 1) a dry, very short high crack; 2) an arc buzz (low sawtooth through a narrow filter,
   * switched on and off at random like a spark gap); 3) a high sizzle that crackles out.
   * Nothing slides down in pitch: that sweep is what made the old sound feel like a fireball.
   */
  zap() {
    const ctx = this.ensure();
    if (!ctx || this.volume <= 0 || !this.noiseBuf) return;
    const t = ctx.currentTime;
    const out = this.sfxBus;
    // 1) Crack: 12 ms of bright noise.
    const crack = ctx.createBufferSource();
    crack.buffer = this.noiseBuf;
    const crackHp = ctx.createBiquadFilter();
    crackHp.type = "highpass";
    crackHp.frequency.value = 2500;
    const crackG = ctx.createGain();
    crackG.gain.setValueAtTime(0.6, t);
    crackG.gain.exponentialRampToValueAtTime(0.001, t + 0.03);
    crack.connect(crackHp).connect(crackG).connect(out);
    crack.start(t, Math.random() * 0.5);
    crack.stop(t + 0.04);
    // 2) Arc buzz: 100-130 Hz sawtooth, nasal band-pass, stuttering gate.
    const dur = 0.16;
    const buzz = ctx.createOscillator();
    buzz.type = "sawtooth";
    buzz.frequency.setValueAtTime(100 + Math.random() * 30, t);
    const buzz2 = ctx.createOscillator();
    buzz2.type = "square";
    buzz2.frequency.setValueAtTime(buzz.frequency.value * 1.51, t);
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = 1800;
    bp.Q.value = 3;
    const gate = ctx.createGain();
    gate.gain.setValueAtTime(0, t);
    for (let k = 0.004; k < dur; k += 0.012 + Math.random() * 0.012) {
      const fade = 1 - k / dur;
      gate.gain.setValueAtTime(Math.random() < 0.75 ? (0.24 + Math.random() * 0.16) * fade : 0, t + k);
    }
    gate.gain.setValueAtTime(0, t + dur);
    buzz.connect(bp);
    buzz2.connect(bp);
    bp.connect(gate).connect(out);
    buzz.start(t);
    buzz2.start(t);
    buzz.stop(t + dur + 0.02);
    buzz2.stop(t + dur + 0.02);
    // 3) Sizzle: very high noise in short random bursts (the crackling of sparks).
    const fizz = ctx.createBufferSource();
    fizz.buffer = this.noiseBuf;
    const fizzHp = ctx.createBiquadFilter();
    fizzHp.type = "highpass";
    fizzHp.frequency.value = 6000;
    const fizzG = ctx.createGain();
    fizzG.gain.setValueAtTime(0, t);
    for (let k = 0.01; k < 0.22; k += 0.008 + Math.random() * 0.02) {
      fizzG.gain.setValueAtTime(Math.random() < 0.5 ? 0.26 * (1 - k / 0.22) : 0, t + k);
    }
    fizzG.gain.setValueAtTime(0, t + 0.22);
    fizz.connect(fizzHp).connect(fizzG).connect(out);
    fizz.start(t, Math.random() * 0.5);
    fizz.stop(t + 0.24);
  }
  /**
   * Kamehameha charge (E held): the DBZ charge sound plays from its start once, then its steady
   * middle part (2 s to 5 s) loops for as long as E stays held.
   */
  kameCharge(id) {
    const ctx = this.ensure();
    const buf = this.samples.kame_charge;
    if (!ctx || this.loops[id]) return;
    if (!buf) { this.tone({ freq: 200, dur: 0.5, slide: 300, type: "sawtooth", gain: 0.1 }); return; }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    src.loopStart = Math.min(2, buf.duration * 0.3);
    src.loopEnd = Math.min(5, buf.duration * 0.85);
    const g = ctx.createGain();
    const t = ctx.currentTime;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.75, t + 0.05);
    src.connect(g).connect(this.sfxBus);
    src.start(t);
    this.loops[id] = { src, g };
  }

  /** Restarts the charge loop if something cut it (pause) while E is still held. */
  kameHold(id) {
    if (this.samples.kame_charge && !this.loops[id]) this.kameCharge(id);
  }

  kameChargeStop(id) { this.stopSampleLoop(id, 0.12); }

  /** Kamehameha fired: the DBZ beam sound, louder for a bigger ball. Each shot has its own id so only its beam fades at impact. */
  kameFire(id, charge = 1) {
    const ctx = this.ensure();
    const buf = this.samples.kame_fire;
    if (!ctx || this.volume <= 0) return;
    const src = buf ? ctx.createBufferSource() : ctx.createOscillator();
    if (buf) src.buffer = buf;
    else {
      src.type = "sawtooth";
      src.frequency.setValueAtTime(90, ctx.currentTime);
      src.frequency.exponentialRampToValueAtTime(50, ctx.currentTime + 0.6);
    }
    const g = ctx.createGain();
    g.gain.value = buf ? 0.6 + 0.35 * charge : 0.13 + 0.09 * charge;
    src.connect(g).connect(this.sfxBus);
    src.start();
    if (!buf) {
      const end = ctx.currentTime + 0.65;
      g.gain.exponentialRampToValueAtTime(0.001, end);
      src.stop(end);
    }
    const entry = { src, g };
    src.onended = () => { if (this.loops[id] === entry) delete this.loops[id]; };
    this.loops[id] = entry;
  }

  /** At impact, a sharp blast rolls into a low rumble for a little over two seconds. */
  kameBlast(id, charge = 1) {
    this.stopSampleLoop(id, 0.12);
    const ctx = this.ensure();
    if (!ctx || this.volume <= 0) return;
    const t = ctx.currentTime;
    const duration = 2.2 + 0.45 * charge;
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuf;
    noise.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(5000, t);
    filter.frequency.exponentialRampToValueAtTime(850, t + 0.18);
    filter.frequency.exponentialRampToValueAtTime(105, t + duration);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.exponentialRampToValueAtTime(0.95 + 0.45 * charge, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.55 + 0.3 * charge, t + 0.52);
    g.gain.exponentialRampToValueAtTime(0.09, t + duration - 0.3);
    g.gain.exponentialRampToValueAtTime(0.001, t + duration);
    noise.connect(filter).connect(g).connect(this.sfxBus);
    noise.start(t);
    noise.stop(t + duration);
    this.tone({ freq: 82, dur: 0.85, slide: -42, type: "sine", gain: 0.27 + 0.14 * charge });
  }

  /** Thunder clap during the Super Sonic attack. */
  thunder() {
    this.noise(0.22, 0.14);
    this.tone({ freq: 180, dur: 0.25, slide: -140, type: "sawtooth", gain: 0.08 });
  }
  transform() { this.tone({ freq: 400, dur: 0.25, slide: 600, type: "sawtooth", gain: 0.14 }); }
  click() { this.tone({ freq: 700, dur: 0.04, type: "square", gain: 0.08 }); }
  goal() { this.tone({ freq: 523, dur: 0.12, gain: 0.13 }); }
}

/** Start and end (seconds) of the part of a buffer that is not silence. */
function audibleRange(buf) {
  const d = buf.getChannelData(0);
  const th = 0.01;
  let a = 0;
  let b = d.length - 1;
  while (a < b && Math.abs(d[a]) < th) a++;
  while (b > a && Math.abs(d[b]) < th) b--;
  return [a / buf.sampleRate, (b + 1) / buf.sampleRate];
}
