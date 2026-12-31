// What the worker does with a request: raises a mountain and works out how it
// is drawn, and then, while the person already looks at it, lets the rivals
// ski it.

import { makeHill, type Hill, type HillData } from '../core/hill.ts';
import { LANDS, type LandId } from '../core/lands.ts';
import { rulesOf, type LevelId } from '../core/levels.ts';
import { measure } from '../core/limits.ts';
import { chooseWay, mannerOf, rideOf, type RivalId, type Rode } from '../core/rivals.ts';
import { buffersOf, buildScene, type SceneData } from '../view/build.ts';
import { LOOKS, lookOf } from '../view/look.ts';
import { drillHill, type DrillId } from './drills.ts';

export interface Place { seed: number; land: LandId; level: LevelId; drill: DrillId | null }
export interface HillRequest extends Place {
  id: number;
  /** False: the page has drawn this mountain already; at most its signs are others. */
  scene: boolean;
  who: readonly RivalId[];
  /** Which descent of the rivals: they do not make the same mistakes twice. */
  attempt: number;
}
export type HillReply = { id: number; type: 'hill'; hill: HillData; scene: SceneData | null } | { id: number; type: 'rivals'; rides: Rode[] };

/** The mountain that was asked for last: a second attempt needs no new one. */
let kept: { key: string; level: LevelId; hill: Hill; /** The ways that the rivals have chosen on it. */ ways: Map<RivalId, number[]> } | null = null;

const pause = (): Promise<void> => new Promise((r) => setTimeout(r, 0));

/** `stale`: something newer has been asked for, this is not needed any more. */
export async function make(r: HillRequest, send: (reply: HillReply, transfer: ArrayBuffer[]) => void, stale: () => boolean): Promise<void> {
  const { seed, land, level, drill } = r;
  await pause(); // someone may be turning over the lands: only the last one is needed
  if (stale()) return;
  const key = `${land} ${seed} ${drill ?? ''}`;
  const rules = rulesOf(level, LANDS[land]);
  if (kept?.key !== key) kept = { key, level, ways: new Map(), hill: measure(drill ? drillHill(drill) : makeHill(seed, LANDS[land]), rules) };
  else if (kept.level !== level) {
    kept.level = level;
    kept.ways.clear();
    measure(kept.hill, rules);
  }
  const { hill, ways } = kept;
  const scene = r.scene ? buildScene(hill, drill ? LOOKS[land] : lookOf(land, seed)) : null;
  const { H, N, ice, plan } = hill.data;
  // A copy: the page gets the numbers for good, and the plan must not change under it.
  const data: HillData = { ...hill.data, plan: { ...plan, passes: plan.passes.map((p) => ({ ...p })) }, H: H.slice(), N: N.slice(), ice: ice.slice() };
  send({ id: r.id, type: 'hill', hill: data, scene }, [data.H.buffer, data.N.buffer, data.ice.buffer, ...(scene ? buffersOf(scene) : [])]);
  const rides: Rode[] = [];
  for (const [i, id] of r.who.entries()) {
    await pause(); // a newer request may have come
    if (stale()) return;
    const way = ways.get(id) ?? chooseWay(hill, rules, id, mannerOf(id, level));
    ways.set(id, way);
    await pause();
    if (stale()) return;
    rides.push(rideOf(hill, rules, level, id, i, r.attempt, way));
  }
  send({ id: r.id, type: 'rivals', rides }, rides.map((q) => q.tape.data.buffer));
}
