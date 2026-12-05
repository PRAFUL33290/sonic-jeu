import assert from "node:assert/strict";
import test from "node:test";
import { compileLead, noteToMidi, parseChord } from "../src/managers/AudioManager.js";
import { BASS, DRUMS, MUSIC } from "../src/managers/MusicTracks.js";

test("every bar of every melody is exactly 16 steps, with valid notes", () => {
  for (const [name, track] of Object.entries(MUSIC)) {
    assert.equal(track.lead.length, track.chords.length, `${name}: one melody bar per chord`);
    track.lead.forEach((bar, i) => {
      let steps = 0;
      for (const token of bar.trim().split(/\s+/)) {
        const [note, len] = token.split(":");
        assert.ok(Number(len) > 0, `${name} bar ${i + 1}: bad length in "${token}"`);
        if (note !== ".") assert.ok(noteToMidi(note) !== null, `${name} bar ${i + 1}: bad note "${note}"`);
        steps += Number(len);
      }
      assert.equal(steps, 16, `${name} bar ${i + 1} has ${steps} steps`);
    });
    track.chords.forEach((c) => assert.ok(parseChord(c), `${name}: bad chord ${c}`));
    assert.ok(DRUMS[track.drums], `${name}: unknown drums ${track.drums}`);
    assert.ok(BASS[track.bass], `${name}: unknown bass ${track.bass}`);
    assert.equal(compileLead(track.lead).steps, track.chords.length * 16);
  }
});

test("note names convert to the right MIDI numbers", () => {
  assert.equal(noteToMidi("A4"), 69);
  assert.equal(noteToMidi("C4"), 60);
  assert.equal(noteToMidi("Bb5"), 82);
  assert.equal(noteToMidi("G#5"), 80);
});
