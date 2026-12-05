/**
 * Original chiptune score for the game (all melodies written for this project).
 *
 * A track has one chord per bar (16 steps of a 16th note) and a lead melody written per bar
 * as "NOTE:steps" tokens ("." is a rest). Every bar of the lead must add up to 16 steps:
 * test/music.test.mjs checks it.
 *
 *   bass:  how the bass plays the chord root ("drive", "pop", "gallop", "soft", "march")
 *   drums: drum pattern ("pop", "drive", "boss", "soft", "none")
 *   arp:   true adds a quiet 16th-note arpeggio of the chord
 *   loop:  false for a one-shot jingle
 */
export const MUSIC = {
  title: {
    bpm: 128, bass: "pop", drums: "pop", arp: true,
    chords: ["C", "G", "Am", "F", "C", "G", "F", "G"],
    lead: [
      "G5:4 C6:2 E6:2 G6:6 .:2",
      "F6:2 E6:2 D6:4 B5:4 G5:4",
      "A5:2 C6:2 E6:4 D6:2 C6:2 B5:4",
      "A5:4 F5:2 A5:2 C6:8",
      "G5:4 C6:2 E6:2 G6:4 A6:4",
      "G6:2 F6:2 D6:4 B5:4 D6:4",
      "C6:2 A5:2 F5:4 A5:2 C6:2 F6:4",
      "E6:4 D6:4 B5:4 .:4",
    ],
  },

  act1: {
    bpm: 150, bass: "drive", drums: "pop", arp: false,
    chords: ["C", "Am", "F", "G", "C", "Am", "Dm", "G", "F", "G", "Em", "Am", "F", "G", "C", "G"],
    lead: [
      "E5:2 G5:2 C6:3 B5:1 C6:2 G5:2 E5:4",
      "A5:2 C6:2 E6:3 D6:1 C6:2 A5:2 E5:4",
      "F5:2 A5:2 C6:2 A5:2 G5:2 F5:2 A5:4",
      "G5:3 A5:1 B5:2 D6:2 B5:2 G5:2 .:4",
      "E5:2 G5:2 C6:3 B5:1 C6:2 E6:2 D6:4",
      "C6:2 B5:2 A5:2 E5:2 A5:2 C6:2 B5:4",
      "A5:2 F5:2 D5:2 F5:2 A5:2 D6:2 C6:4",
      "B5:2 G5:2 D5:2 G5:2 B5:4 .:4",
      "C6:4 A5:2 F5:2 C6:2 D6:2 C6:4",
      "B5:4 G5:2 D5:2 B5:2 C6:2 D6:4",
      "E6:3 D6:1 B5:2 G5:2 E5:2 G5:2 B5:4",
      "C6:3 B5:1 A5:2 E5:2 C5:2 E5:2 A5:4",
      "F5:2 A5:2 C6:2 F6:2 E6:2 C6:2 A5:4",
      "G5:2 B5:2 D6:2 G6:2 F6:2 D6:2 B5:4",
      "C6:2 .:2 C6:1 C6:1 D6:2 E6:4 G6:4",
      "G6:6 .:2 D6:2 B5:2 G5:4",
    ],
  },

  act2: {
    bpm: 156, bass: "drive", drums: "drive", arp: true,
    chords: ["F", "Dm", "Bb", "C", "F", "Dm", "Gm", "C", "Bb", "C", "Am", "Dm", "Gm", "C", "F", "C"],
    lead: [
      "C6:2 A5:1 C6:1 .:2 F6:2 E6:2 C6:2 A5:4",
      "D6:2 A5:1 D6:1 .:2 F6:2 E6:2 D6:2 A5:4",
      "D6:2 Bb5:2 F5:2 Bb5:2 D6:2 F6:2 D6:4",
      "E6:3 C6:1 G5:2 C6:2 E6:2 G6:2 E6:4",
      "F6:2 E6:2 C6:2 A5:2 C6:2 A5:2 F5:4",
      "F5:2 A5:2 D6:2 F6:2 E6:2 D6:2 A5:4",
      "G5:2 Bb5:2 D6:2 G6:2 F6:2 D6:2 Bb5:4",
      "C6:2 E6:2 G6:4 E6:2 C6:2 .:4",
      "F6:4 D6:2 Bb5:2 F6:2 G6:2 F6:4",
      "E6:4 C6:2 G5:2 E6:2 F6:2 G6:4",
      "A6:3 G6:1 E6:2 C6:2 A5:2 C6:2 E6:4",
      "F6:3 E6:1 D6:2 A5:2 F5:2 A5:2 D6:4",
      "Bb5:2 D6:2 G6:2 Bb5:2 D6:2 G6:2 F6:4",
      "E6:2 G6:2 C7:2 G6:2 E6:2 C6:2 G5:4",
      "A5:2 C6:2 F6:4 E6:2 F6:2 A6:4",
      "G6:6 .:2 E6:2 C6:2 G5:4",
    ],
  },

  act3: {
    bpm: 160, bass: "gallop", drums: "drive", arp: true,
    chords: ["Am", "F", "G", "Em", "Am", "F", "G", "E"],
    lead: [
      "A5:2 C6:2 E6:2 A5:2 C6:2 E6:2 A6:4",
      "F6:2 E6:2 C6:2 A5:2 F5:2 A5:2 C6:4",
      "D6:2 B5:2 G5:2 B5:2 D6:2 G6:2 F6:4",
      "E6:4 B5:2 G5:2 E5:2 G5:2 B5:4",
      "A5:1 A5:1 .:2 C6:2 E6:2 D6:2 C6:2 B5:2 A5:2",
      "C6:2 A5:2 F5:2 A5:2 C6:2 F6:2 E6:4",
      "D6:2 G6:2 D6:2 B5:2 G5:2 B5:2 D6:4",
      "E6:2 G#5:2 B5:2 E6:2 G#6:4 .:4",
    ],
  },

  boss: {
    bpm: 168, bass: "gallop", drums: "boss", arp: false,
    chords: ["Dm", "Dm", "Bb", "A", "Dm", "Dm", "Gm", "A"],
    lead: [
      "D5:2 D5:2 F5:2 D5:2 A5:2 G5:2 F5:2 E5:2",
      "D5:2 D5:2 F5:2 A5:2 D6:4 C#6:4",
      "Bb5:2 A5:2 F5:2 D5:2 F5:2 A5:2 Bb5:4",
      "A5:2 E5:2 C#5:2 E5:2 A5:2 C#6:2 E6:4",
      "D6:2 .:2 D6:2 .:2 F6:2 E6:2 D6:2 A5:2",
      "F5:2 A5:2 D6:2 F6:2 E6:4 D6:4",
      "G5:2 Bb5:2 D6:2 G6:2 F6:2 D6:2 Bb5:4",
      "A5:2 C#6:2 E6:2 A6:2 G6:2 E6:2 C#6:4",
    ],
  },

  special: {
    bpm: 112, bass: "soft", drums: "soft", arp: true,
    chords: ["F", "Em", "Dm", "C", "F", "G", "Em", "Am"],
    lead: [
      "A5:6 C6:2 F6:8",
      "G6:6 E6:2 B5:8",
      "F6:6 D6:2 A5:8",
      "E6:4 G6:4 C6:8",
      "A5:4 C6:4 F6:4 A6:4",
      "G6:4 D6:4 B5:8",
      "E6:4 G6:4 B6:8",
      "A6:8 E6:4 C6:4",
    ],
  },

  clear: {
    bpm: 150, bass: "march", drums: "pop", arp: false, loop: false,
    chords: ["C", "G", "C"],
    lead: [
      "C6:2 C6:1 C6:1 E6:2 G6:2 C7:4 .:4",
      "B6:2 G6:2 D7:4 B6:2 G6:2 D6:4",
      "C7:12 .:4",
    ],
  },
};

/** 16-step drum lanes: x = hit. */
export const DRUMS = {
  pop: { kick: "x.......x.x.....", snare: "....x.......x...", hat: "x.x.x.x.x.x.x.x." },
  drive: { kick: "x...x...x...x...", snare: "....x.......x..x", hat: "..x...x...x...x." },
  boss: { kick: "x..x..x.x..x..x.", snare: "....x.......x...", hat: "xxxxxxxxxxxxxxxx" },
  soft: { kick: "x...............", snare: "............x...", hat: "..x...x...x...x." },
  none: { kick: "", snare: "", hat: "" },
};

/** Bass rhythm per bar: "r" root, "o" octave up, "f" fifth, "." rest. */
export const BASS = {
  drive: "r.o.r.o.r.o.r.o.",
  pop: "r...r.f.r...o.f.",
  gallop: "r.rrr.rrr.rrr.ro",
  soft: "r.......f.......",
  march: "r...f...r...f...",
};
