// Addresses that open a mountain: ?seed=29&land=alps&level=2. And the
// mountain of the day, the same for everybody.

import { LAND_IDS, type LandId } from '../core/lands.ts';
import type { LevelId } from '../core/levels.ts';
import { mix } from '../core/math.ts';

export const SEEDS = 9999;

export interface Address { seed: number | null; land: LandId | null; level: LevelId | null }

export function parseAddress(search: string): Address {
  const q = new URLSearchParams(search);
  const seed = q.get('seed') ?? '';
  const land = q.get('land') as LandId | null;
  const level = q.get('level') ?? '';
  return {
    seed: /^\d{1,7}$/.test(seed) ? Number(seed) : null,
    land: land && LAND_IDS.includes(land) ? land : null,
    level: /^[012]$/.test(level) ? (Number(level) as LevelId) : null,
  };
}

export const addressOf = (seed: number, land: LandId, level: LevelId): string => `?seed=${seed}&land=${land}&level=${level}`;

/** By the date on the clock of the player, so that a day begins at their midnight. */
export function hillOfDay(now: Date): { seed: number; land: LandId } {
  const day = now.getFullYear() * 10000 + (now.getMonth() + 1) * 100 + now.getDate();
  return { seed: 1 + (mix(day, 404) % SEEDS), land: LAND_IDS[Math.floor(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 864e5) % LAND_IDS.length]! };
}

export const randomSeed = (): number => 1 + Math.floor(Math.random() * SEEDS);
