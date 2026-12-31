// The melodies: one for every land, all of them written for this game. A bar
// is a row of "note:length", in eighths; "r" is a rest. Under every bar lies
// a chord, and the pattern of the land plays it.

import type { LandId } from '../core/lands.ts';
import type { Voice } from './voices.ts';

export interface Note { /** Seconds from the start of the line. */ at: number; midi: number; gain: number; voice: Voice; /** Let go after so many seconds. */ hold?: number }
export interface Line { notes: Note[]; /** Seconds. */ length: number }

interface Song {
  /** Eighths in a bar, and how long an eighth is, s. */
  bar: number;
  eighth: number;
  lead: Voice;
  /** Transposes the lead, semitones, and how loud it is. */
  gain: number;
  /** The accompaniment: when in the bar, which tone of the chord (0 is the bass), how loud, by what. */
  under: readonly [at: number, tone: number, gain: number, voice: Voice][];
  lines: { tune: string; chords: string }[];
  form: readonly number[];
  /** Seconds of quiet after a round. */
  rest: number;
  echo: number;
}

export const SONGS: Record<LandId, Song> = {
  // A quick dance in two, with the raised fourth of the mountains: a pipe over tsymbaly.
  karpaty: {
    bar: 4, eighth: 0.21, lead: 'pipe', gain: 0.33, rest: 2.2, echo: 0.42,
    under: [[0, 0, 0.32, 'string'], [1, 2, 0.17, 'hammer'], [2, 1, 0.2, 'string'], [3, 2, 0.2, 'hammer'], [3.5, 3, 0.12, 'hammer']],
    lines: [
      { tune: 'a4:1 b4:1 c5:1 b4:1 | a4:1 g#4:1 a4:2 | d5:1 c5:1 b4:1 a4:1 | g#4:1 f4:1 e4:2 | a4:1 b4:1 c5:1 e5:1 | d5:1 c5:1 b4:2 | c5:1 b4:1 a4:1 g#4:1 | a4:4', chords: 'Dm Dm Dm E Am G E Am' },
      { tune: 'e5:2 e5:1 f5:1 | e5:1 d5:1 c5:2 | d5:2 d5:1 e5:1 | d5:1 c5:1 b4:2 | c5:1 e5:1 d5:1 c5:1 | b4:1 a4:1 g#4:2 | a4:1 c5:1 b4:1 g#4:1 | a4:4', chords: 'Am Am G G C E E Am' },
      { tune: 'a5:3 g#5:1 | f#5:1 e5:1 d5:2 | e5:3 d5:1 | c5:1 b4:1 a4:2 | c5:1 c5:1 d5:1 e5:1 | d5:1 b4:1 g4:2 | b4:1 c5:1 b4:1 g#4:1 | a4:2 r:2', chords: 'Am D Am Am C G E Am' },
    ],
    form: [0, 0, 1, 1, 2, 1],
  },
  // Few notes and much air, as when snow falls: a koto and an icicle.
  japan: {
    bar: 8, eighth: 0.27, lead: 'koto', gain: 0.6, rest: 3, echo: 0.54,
    under: [[0, 0, 0.4, 'string'], [4, 1, 0.22, 'koto'], [6, 3, 0.12, 'bell']],
    lines: [
      { tune: 'd5:3 eb5:1 d5:2 bb4:2 | a4:6 g4:2 | a4:2 bb4:1 a4:1 g4:2 eb4:2 | d4:6 r:2', chords: 'Gm Dsus Eb Dsus' },
      { tune: 'a4:2 bb4:2 d5:4 | eb5:3 d5:1 bb4:2 a4:2 | g4:2 a4:1 bb4:1 a4:4 | d4:2 a4:2 d5:4', chords: 'Gm Eb Dsus Dsus' },
      { tune: 'g5:3 a5:1 g5:4 | eb5:2 d5:2 bb4:4 | a4:2 d5:2 eb5:2 d5:2 | d5:8', chords: 'Eb Gm Dsus Gm' },
    ],
    form: [0, 1, 0, 2],
  },
  // A slow waltz that a horn could play from one side of a valley to the other.
  alps: {
    bar: 6, eighth: 0.23, lead: 'horn', gain: 0.46, rest: 2.6, echo: 0.69,
    under: [[0, 0, 0.42, 'string'], [2, 2, 0.2, 'string'], [4, 3, 0.18, 'string'], [4, 5, 0.07, 'bell']],
    lines: [
      { tune: 'd4:2 g4:2 b4:2 | d5:4 b4:2 | c5:2 a4:2 f#4:2 | g4:6 | e4:2 g4:2 c5:2 | b4:4 g4:2 | a4:2 b4:2 a4:2 | d4:6', chords: 'G G D G C G D D' },
      { tune: 'd4:2 g4:2 b4:2 | d5:4 e5:2 | d5:2 b4:2 g4:2 | c5:6 | c5:2 e5:2 d5:2 | b4:4 g4:2 | a4:2 d4:2 f#4:2 | g4:6', chords: 'G G G C C G D G' },
      { tune: 'b4:3 c5:1 b4:2 | a4:6 | a4:3 b4:1 a4:2 | g4:6 | e5:2 d5:2 c5:2 | b4:2 a4:2 g4:2 | a4:4 b4:2 | d5:6', chords: 'Em D D G C G D D' },
    ],
    form: [0, 1, 2, 1],
  },
  // An evening by a stove at the end of a road: plucked strings, and somebody whistles.
  alaska: {
    bar: 8, eighth: 0.25, lead: 'pipe', gain: 0.3, rest: 2.8, echo: 0.5,
    under: [[0, 0, 0.46, 'string'], [2, 2, 0.24, 'string'], [3, 3, 0.2, 'string'], [4, 1, 0.34, 'string'], [5, 3, 0.18, 'string'], [6, 4, 0.22, 'string'], [7, 2, 0.16, 'string']],
    lines: [
      { tune: 'e4:2 a4:2 b4:1 c#5:3 | b4:1 a4:1 f#4:2 e4:4 | a4:2 b4:1 c#5:1 e5:2 c#5:2 | b4:6 r:2', chords: 'A D A E' },
      { tune: 'e4:2 a4:2 b4:1 c#5:3 | b4:1 a4:1 f#4:2 a4:4 | c#5:2 b4:1 a4:1 b4:2 f#4:2 | a4:6 r:2', chords: 'A D E A' },
      { tune: 'f#5:2 e5:1 c#5:1 e5:4 | f#5:2 e5:1 c#5:1 b4:4 | c#5:1 b4:1 a4:2 f#4:2 a4:2 | e4:6 r:2', chords: 'D A D E' },
    ],
    form: [0, 1, 2, 1],
  },
};

const LETTER: Record<string, number> = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
const degree = (name: string): number => LETTER[name[0]!.toLowerCase()]! + (name.includes('#') ? 1 : 0) - (/^.b/.test(name) ? 1 : 0);
/** "g#4" is G sharp of the fourth octave, "eb5" E flat of the fifth. */
export const midiOf = (name: string): number => 12 * (Number(name.slice(-1)) + 1) + degree(name);

/** The tones of a chord from the bass up: the root, its fifth, and the chord above it. */
export function chordOf(name: string): number[] {
  const [, letter = 'c', kind = ''] = /^([A-G][#b]?)(m|sus)?$/.exec(name)!;
  const root = 36 + ((degree(letter) - 0 + 12) % 12);
  const third = kind === 'm' ? 3 : kind === 'sus' ? 5 : 4;
  const low = root < 40 ? root + 12 : root;
  return [low, low + 7, low + 12, low + 12 + third, low + 19, low + 24];
}

export const barsOf = (tune: string): { name: string; long: number }[][] => tune.split('|').map((b) => b.trim().split(/\s+/).map((q) => {
  const [name, long] = q.split(':');
  return { name: name!, long: Number(long) };
}));

/** A line of a song as notes in time. A hand is never quite even. */
export function lineOf(land: LandId, i: number, rng: () => number): Line {
  const song = SONGS[land];
  const { tune, chords } = song.lines[song.form[i % song.form.length]!]!;
  const notes: Note[] = [];
  const names = chords.split(' ');
  barsOf(tune).forEach((bar, b) => {
    let at = b * song.bar;
    bar.forEach(({ name, long }, k) => {
      if (name !== 'r') notes.push({ at: at * song.eighth + rng() * 0.012, midi: midiOf(name), gain: song.gain * (k === 0 ? 1.08 : 0.92 + rng() * 0.1), voice: song.lead, hold: song.lead === 'koto' ? undefined : long * song.eighth * 0.94 });
      at += long;
    });
    const tones = chordOf(names[b]!);
    for (const [when, tone, gain, voice] of song.under) {
      let midi = tones[tone]!;
      if (voice === 'hammer' || voice === 'bell') midi += 12;
      if (voice === 'bell' && midi < 67) midi += 12;
      if (voice === 'koto' && midi < 48) midi += 12;
      notes.push({ at: (b * song.bar + when) * song.eighth + rng() * 0.015, midi, gain: gain * (0.92 + rng() * 0.16), voice });
    }
  });
  return { notes, length: names.length * song.bar * song.eighth };
}

/** The instruments of a land. */
export const voicesOf = (land: LandId): Voice[] => [...new Set([SONGS[land].lead, ...SONGS[land].under.map((u) => u[3])])];
