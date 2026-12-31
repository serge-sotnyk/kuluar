// What the browser remembers. The site shares its origin with other games, so
// every key starts with "kuluar".

import type { PictureSetting } from '../view/quality.ts';
import type { LanguageSetting } from '../ui/i18n.ts';

export interface Settings { version: 1; language: LanguageSetting; picture: PictureSetting; fps: boolean }
export const DEFAULTS: Settings = { version: 1, language: 'auto', picture: 'auto', fps: false };

const oneOf = <T>(list: readonly T[], v: unknown, fallback: T): T => (list.includes(v as T) ? (v as T) : fallback);

export function parseSettings(data: unknown): Settings {
  const s = (typeof data === 'object' && data !== null ? data : {}) as Partial<Record<keyof Settings, unknown>>;
  return {
    version: 1,
    language: oneOf(['auto', 'uk', 'en'] as const, s.language, DEFAULTS.language),
    picture: oneOf(['auto', 'full', 'simple', 'plain'] as const, s.picture, DEFAULTS.picture),
    fps: s.fps === true,
  };
}

function read(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null');
  } catch {
    return null; // damaged, or storage is blocked
  }
}
function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage is blocked (private mode): it just is not kept.
  }
}
export const loadSettings = (): Settings => parseSettings(read('kuluar.settings'));
export const saveSettings = (s: Settings): void => write('kuluar.settings', s);
