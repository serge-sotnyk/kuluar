// What the browser remembers. The site shares its origin with other games, so
// every key starts with "kuluar". Nothing that is read is trusted: storage
// may be damaged, or written by an older version.

import { LAND_IDS, type LandId } from '../core/lands.ts';
import type { LevelId } from '../core/levels.ts';
import { RIVALS, type RivalId } from '../core/rivals.ts';
import { pack, unpack, type Tape } from '../core/tape.ts';
import type { LanguageSetting } from '../ui/i18n.ts';
import type { PictureSetting } from '../view/quality.ts';
import type { SoundSetting } from '../audio/sound.ts';
import type { Cup } from './cup.ts';

export interface Settings {
  language: LanguageSetting;
  picture: PictureSetting;
  fps: boolean;
  effects: SoundSetting;
  music: SoundSetting;
  land: LandId;
  level: LevelId;
  /** The person has seen the exercises, or did not want them. */
  met: boolean;
}
export const DEFAULTS: Settings = { language: 'auto', picture: 'auto', fps: false, effects: { on: true, volume: 4 }, music: { on: true, volume: 3 }, land: 'karpaty', level: 0, met: false };

const oneOf = <T>(list: readonly T[], v: unknown, fallback: T): T => (list.includes(v as T) ? (v as T) : fallback);
type Loose = Record<string, unknown>;
const record = (v: unknown): Loose => (typeof v === 'object' && v !== null ? (v as Loose) : {});
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

function sound(v: unknown, fallback: SoundSetting): SoundSetting {
  const s = record(v);
  return { on: typeof s.on === 'boolean' ? s.on : fallback.on, volume: finite(s.volume) && s.volume >= 1 && s.volume <= 5 ? Math.round(s.volume) : fallback.volume };
}

export function parseSettings(data: unknown): Settings {
  const s = record(data);
  return {
    language: oneOf(['auto', 'uk', 'en'] as const, s.language, DEFAULTS.language),
    picture: oneOf(['auto', 'full', 'simple', 'plain'] as const, s.picture, DEFAULTS.picture),
    fps: s.fps === true,
    effects: sound(s.effects, DEFAULTS.effects),
    music: sound(s.music, DEFAULTS.music),
    land: oneOf(LAND_IDS, s.land, DEFAULTS.land),
    level: oneOf([0, 1, 2] as const, s.level, DEFAULTS.level),
    met: s.met === true,
  };
}

function read(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(`kuluar.${key}`) ?? 'null');
  } catch {
    return null; // damaged, or storage is blocked
  }
}
function write(key: string, value: unknown): void {
  try {
    if (value === null) localStorage.removeItem(`kuluar.${key}`);
    else localStorage.setItem(`kuluar.${key}`, JSON.stringify(value));
  } catch {
    // Storage is blocked or full: it just is not kept.
  }
}

export const loadSettings = (): Settings => parseSettings(read('settings'));
export const saveSettings = (s: Settings): void => write('settings', s);

// ---- The best descents, with their ghosts ----

export interface Best { t: number; falls: number; tape: Tape | null }
interface Kept { key: string; t: number; falls: number; path?: string }
/** So many mountains are remembered, and the last few of them with a ghost. */
const RECORDS = 80;
const GHOSTS = 12;

export const hillKey = (land: LandId, seed: number, level: LevelId): string => `${land}.${seed}.${level}`;

function parseRecords(data: unknown): Kept[] {
  if (!Array.isArray(data)) return [];
  return data.map(record).filter((r) => typeof r.key === 'string' && finite(r.t) && r.t > 5 && finite(r.falls))
    .map((r) => ({ key: r.key as string, t: r.t as number, falls: r.falls as number, ...(typeof r.path === 'string' ? { path: r.path } : {}) }));
}

export function bestOf(key: string): Best | null {
  const r = parseRecords(read('records')).find((q) => q.key === key);
  return r ? { t: r.t, falls: r.falls, tape: r.path ? unpack(r.path, r.t) : null } : null;
}

/** Keeps the descent if it is the best one here. True if it is. */
export function keepBest(key: string, tape: Tape): boolean {
  const all = parseRecords(read('records'));
  const old = all.find((q) => q.key === key);
  if (old && old.t <= tape.t) return false;
  const list: Kept[] = [{ key, t: tape.t, falls: tape.falls.length, path: pack(tape) }, ...all.filter((q) => q.key !== key)].slice(0, RECORDS);
  list.forEach((r, i) => {
    if (i >= GHOSTS) delete r.path;
  });
  write('records', list);
  return true;
}

// ---- The unfinished cup ----

export function parseCup(data: unknown): Cup | null {
  const c = record(data);
  if (!Array.isArray(c.hills) || c.hills.length !== 3 || !Array.isArray(c.who) || c.who.length !== 3 || !c.who.every((id) => RIVALS.includes(id as RivalId))) return null;
  if (!LAND_IDS.includes(c.land as LandId) || ![0, 1, 2].includes(c.level as number)) return null;
  const good = c.hills.every((v) => {
    const q = record(v);
    return finite(q.seed) && Array.isArray(q.times) && q.times.length <= 2 && q.times.every((row) => Array.isArray(row) && row.length === 4 && row.every(finite));
  });
  return good ? (data as Cup) : null;
}
export const loadCup = (): Cup | null => parseCup(read('cup'));
export const saveCup = (c: Cup | null): void => write('cup', c);
