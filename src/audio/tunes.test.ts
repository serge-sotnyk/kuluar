import { describe, expect, it } from 'vitest';
import { LAND_IDS } from '../core/lands.ts';
import { createRng } from '../core/math.ts';
import { barsOf, chordOf, lineOf, midiOf, SONGS } from './tunes.ts';
import { hertz, VOICES, type Voice } from './voices.ts';

describe.each(LAND_IDS)('the melody of %s', (land) => {
  const song = SONGS[land];
  it('is written in whole bars, a chord to each', () => {
    for (const { tune, chords } of song.lines) {
      const bars = barsOf(tune);
      for (const bar of bars) expect(bar.reduce((s, n) => s + n.long, 0)).toBe(song.bar);
      expect(chords.split(' ')).toHaveLength(bars.length);
    }
  });
  it('comes home at the end', () => {
    const last = song.lines[song.form[song.form.length - 1]!]!;
    const chord = chordOf(last.chords.split(' ').pop()!).map((m) => m % 12);
    const note = barsOf(last.tune).pop()!.filter((n) => n.name !== 'r').pop()!;
    expect(chord).toContain(midiOf(note.name) % 12);
  });
  it('stays near the sounds that are computed', () => {
    const rng = createRng(4);
    for (let i = 0; i < song.form.length; i++) {
      const { notes, length } = lineOf(land, i, rng);
      expect(length).toBeGreaterThan(4);
      for (const n of notes) {
        expect(n.at).toBeLessThan(length);
        expect(n.gain).toBeLessThan(0.7);
        expect(Math.min(...VOICES[n.voice].at.map((m) => Math.abs(m - n.midi)))).toBeLessThanOrEqual(6);
      }
    }
  });
});

describe('the instruments', () => {
  const rate = 24000;
  it.each(Object.keys(VOICES) as Voice[])('%s sounds at its pitch and is not too loud', (voice) => {
    for (const midi of [VOICES[voice].at[0]!, VOICES[voice].at[VOICES[voice].at.length - 1]!]) {
      const s = VOICES[voice].make(midi, rate);
      expect(s.reduce((top, v) => Math.max(top, Math.abs(v)), 0)).toBeLessThanOrEqual(1);
      // How strong a tone is in the sound; the right one beats its neighbours a semitone away.
      const power = (f: number): number => {
        let [c, q] = [0, 0];
        for (let i = 1200; i < 15600; i++) {
          c += s[i]! * Math.cos((2 * Math.PI * f * i) / rate);
          q += s[i]! * Math.sin((2 * Math.PI * f * i) / rate);
        }
        return Math.hypot(c, q);
      };
      const right = power(hertz(midi));
      expect(right).toBeGreaterThan(power(hertz(midi - 1)));
      expect(right).toBeGreaterThan(power(hertz(midi + 1)));
    }
  });
});
