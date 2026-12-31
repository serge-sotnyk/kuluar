// Now and then, after the finish, somebody says a word about what has just
// happened on the mountain.

import type { RivalId } from '../core/rivals.ts';

export type RemarkId =
  | 'yurkoFell' | 'yurkoWon' | 'kseniaWon' | 'kseniaSteady' | 'dzvinkaWon' | 'dzvinkaLost' | 'ostapFell' | 'ostapStood'
  | 'solomiaWood' | 'mykhasAhead' | 'mykhasLast' | 'meClean' | 'meLostSki' | 'meMany' | 'close';

export interface Outcome {
  /** The player's place from 1, falls, and whether a ski ran away. */
  place: number;
  falls: number;
  lostSki: boolean;
  /** Seconds to the nearest rival, either way. */
  near: number;
  rivals: { id: RivalId; place: number; falls: number }[];
}

/** Not every time: a joke that is always there is not one. */
const OFTEN = 0.6;

/** Who says what, or null. `roll`: a random number of 0..1. */
export function remark(o: Outcome, roll: () => number): { who: RivalId; id: RemarkId } | null {
  if (roll() > OFTEN) return null;
  const list: { who: RivalId; id: RemarkId; weight: number }[] = [];
  const add = (who: RivalId, id: RemarkId, weight = 1): void => void list.push({ who, id, weight });
  for (const { id, place, falls } of o.rivals) {
    if (id === 'yurko') {
      if (place === 1) add(id, 'yurkoWon', 4);
      else if (falls >= 2) add(id, 'yurkoFell', 2);
    } else if (id === 'ksenia') {
      if (place === 1) add(id, 'kseniaWon', 3);
      else if (!falls) add(id, 'kseniaSteady');
    } else if (id === 'dzvinka') {
      if (place === 1) add(id, 'dzvinkaWon');
      else if (o.place < place) add(id, 'dzvinkaLost', 3);
    } else if (id === 'ostap') add(id, falls ? 'ostapFell' : 'ostapStood');
    else if (id === 'solomia') add(id, 'solomiaWood');
    else if (place < o.place) add(id, 'mykhasAhead', 2);
    else if (place === 4) add(id, 'mykhasLast', 2);
    if (o.lostSki) add(id, 'meLostSki', 1.5);
    else if (o.falls >= 4) add(id, 'meMany');
    else if (!o.falls && o.place === 1) add(id, 'meClean', 0.6);
    if (o.near < 0.5) add(id, 'close', 1.2);
  }
  let at = roll() * list.reduce((s, q) => s + q.weight, 0);
  return list.find((q) => (at -= q.weight) <= 0) ?? null;
}
