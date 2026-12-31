// The lands: sets of numbers for one generator and one physics. What a land
// looks like is in src/view/look.ts.

export type LandId = 'karpaty' | 'japan' | 'alps' | 'alaska';

export interface Snow {
  /** What the edges hold, m/s²: on snow and on ice. */
  grip: readonly [snow: number, ice: number];
  friction: readonly [snow: number, ice: number];
  /** Drag of the air (and of deep snow), per metre. */
  drag: readonly [snow: number, ice: number];
  /** Metres a second that a soft landing forgives on top of the legs. */
  forgives: number;
}

export interface Land {
  id: LandId | 'bench';
  snow: Snow;
  /** The height of a cliff: from `least`, up to `span` more, metres. */
  cliff: { least: number; span: number };
  /** Of the passes that are not the easy one: the part that is couloirs; the rest are cliffs. */
  chutes: number;
  /** Of the passes that are not the easy one: the part that is forest. */
  woods: number;
  /** The easy pass of a band is a way round, not a forest, with this probability. */
  round: number;
  /** Half of the width of a couloir, metres. */
  chuteWidth: number;
  /** A ridge between two bands, with this probability. */
  spines: number;
  /** How steep it is, in parts of the test bench. */
  steep: number;
  /** Where the noise becomes ice: lower means more of it. */
  ice: readonly [from: number, to: number];
  /** Loose trees: how many are tried, and where the noise lets them stand (higher means fewer). */
  trees: { tries: number; from: number };
  rocks: number;
}

/** The mountain of the test bench (prototype.html): the control descents are measured on it. */
export const BENCH: Land = {
  id: 'bench',
  snow: { grip: [17, 7.5], friction: [0.085, 0.02], drag: [0.0058, 0.0044], forgives: 0 },
  cliff: { least: 3.5, span: 6.2 },
  chutes: 0.24,
  woods: 0,
  round: 0.55,
  chuteWidth: 8,
  spines: 0.8,
  steep: 1,
  ice: [0.38, 0.55],
  trees: { tries: 640, from: 0.12 },
  rocks: 120,
};

export const LANDS: Record<LandId, Land> = {
  // Forests, low cliffs, few ridges: there is almost always a way on.
  karpaty: {
    ...BENCH, id: 'karpaty', cliff: { least: 3, span: 4.4 }, chutes: 0.16, woods: 0.3, round: 0.4, spines: 0.5,
    trees: { tries: 1150, from: 0.04 }, rocks: 90,
  },
  // Deep snow: slower, and it forgives a landing. Birches everywhere, no ice.
  japan: {
    ...BENCH, id: 'japan', snow: { grip: [15.5, 7.5], friction: [0.1, 0.03], drag: [0.0074, 0.005], forgives: 1.5 },
    cliff: { least: 3.5, span: 6 }, chutes: 0.18, woods: 0.26, round: 0.45, spines: 0.65, ice: [0.8, 1.1], trees: { tries: 1250, from: 0 }, rocks: 60,
  },
  // High cliffs, narrow couloirs, ice.
  alps: { ...BENCH, id: 'alps', cliff: { least: 5, span: 5.4 }, chutes: 0.4, round: 0.75, chuteWidth: 6, spines: 0.8, ice: [0.16, 0.36], trees: { tries: 260, from: 0.2 }, rocks: 190 },
  // Ridges between all the bands, the steepest and the fastest.
  alaska: { ...BENCH, id: 'alaska', cliff: { least: 3.5, span: 6 }, chutes: 0.26, round: 0.85, spines: 1, steep: 1.12, ice: [0.32, 0.52], trees: { tries: 110, from: 0.25 }, rocks: 130 },
};
export const LAND_IDS: readonly LandId[] = ['karpaty', 'japan', 'alps', 'alaska'];
