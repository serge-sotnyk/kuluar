// The menus: what stands on every one of them. The flow of the game is in
// app.ts; here are only the pieces and what they call.

import { VOLUMES } from '../audio/sound.ts';
import { LAND_IDS } from '../core/lands.ts';
import { LEVELS } from '../core/levels.ts';
import { hillName } from '../core/names.ts';
import { nextOf, table as standings, type Cup } from '../game/cup.ts';
import type { DrillId } from '../game/drills.ts';
import { hillOfDay } from '../game/address.ts';
import type { Settings } from '../game/storage.ts';
import { applyUpdate, canInstall, fullscreenAvailable, install, packaged, television, toggleFullscreen, updateReady } from '../platform/app.ts';
import type { Pace } from '../view/quality.ts';
import type { Vec3 } from '../view/vec.ts';
import { h } from './dom.ts';
import { clock, number, type Language, type Strings } from './i18n.ts';
import { note, speaker } from './icons.ts';
import { entry, GEAR, round, table, type Row } from './panels.ts';
import { button, choice, volume } from './widgets.ts';

export interface Finish {
  rows: { name: string; color: Vec3; me: boolean; t: number; falls: number }[];
  /** From 1. */
  place: number;
  /** The best time here before this descent. */
  before: number | null;
  record: boolean;
  remark: { name: string; color: Vec3; text: string } | null;
}

/** What the menus know and what they can do. */
export interface Host {
  t: Strings;
  language: Language;
  settings: Settings;
  cup: Cup | null;
  mode: 'race' | 'cup' | 'day' | 'drill';
  title: string;
  best: number | null;
  pace: Pace | null;
  finish: Finish | null;
  drill: { id: DrillId; good: boolean } | null;
  hint: 'keys' | 'mouse' | 'touch' | 'remote';
  change(patch: Partial<Settings>): void;
  quieter(): void;
  race(): void;
  openCup(): void;
  newCup(): void;
  day(): void;
  drills(): void;
  nextDrill(): void;
  toSettings(): void;
  go(): void;
  again(): void;
  newHill(): void;
  goOn(): void;
  home(): void;
}

/** A screen: words above the mountain, and the controls below them or beside it. */
export interface Built { head: HTMLElement | null; sheet: HTMLElement; middle?: boolean }

const main = (b: HTMLButtonElement): HTMLButtonElement => {
  b.dataset.default = '';
  return b;
};

/** Language, sound and settings: on the first screen, at hand. */
export function corner(o: Host): HTMLElement {
  const { t, settings: s, language } = o;
  const silent = !s.effects.on && !s.music.on;
  const label = s.music.on ? t.muted.all : silent ? t.muted.none : t.muted.effects;
  const other = language === 'uk' ? 'en' : 'uk';
  const words = h('button.round.words', { type: 'button', 'data-nav': true, lang: other, 'aria-label': other === 'en' ? 'English' : 'Українська', onclick: () => o.change({ language: other }) }, other === 'en' ? 'EN' : 'УК');
  return h('div.corner', null, words, round(s.music.on ? note(true) : speaker(!silent), label, () => o.quieter()), round(GEAR, t.settings, () => o.toSettings()));
}

export function home(o: Host): Built {
  const { t, settings: s, language } = o;
  const now = new Date();
  const next = o.cup && nextOf(o.cup);
  const going = next && (next.hill > 0 || next.attempt > 0);
  const date = now.toLocaleDateString(language === 'uk' ? 'uk-UA' : 'en-GB', { day: 'numeric', month: 'long' });
  return {
    head: h('header', null, h('h1', null, t.title), h('p.tagline', null, t.tagline)),
    sheet: h('section.sheet.home', null,
      h('div.modes', null,
        main(entry(t.race, t.raceNote, () => o.race(), true)),
        entry(going ? t.cupGoOn : t.cup, going ? t.cupGoOnNote(next.hill + 1, next.attempt + 1) : t.cupNote, () => o.openCup()),
        entry(t.day, t.dayNote(date, t.lands[hillOfDay(now).land]), () => o.day()),
        entry(t.drills, t.drillsNote, () => o.drills())),
      h('div.setup', null,
        choice(t.land, LAND_IDS.map((value) => ({ value, label: t.lands[value] })), s.land, (land) => o.change({ land })),
        h('p.about', null, t.landNotes[s.land]),
        choice(t.level, ([0, 1, 2] as const).map((value) => ({ value, label: t.levels[value] })), s.level, (level) => o.change({ level })),
        h('p.about', null, t.levelNotes[s.level]))),
  };
}

export function settings(o: Host): Built {
  const { t, settings: s, language, pace: p } = o;
  const more: HTMLElement[] = [];
  if (updateReady()) more.push(button(t.update, () => applyUpdate()));
  if (canInstall()) more.push(button(t.install, () => void install()));
  if (fullscreenAvailable() && !television && !packaged) more.push(button(t.fullscreen, () => void toggleFullscreen()));
  return {
    head: null,
    middle: true,
    sheet: h('section.sheet.settings', null,
      h('h2', null, t.settings),
      choice(t.language, (['uk', 'en'] as const).map((value) => ({ value, label: value === 'uk' ? 'Українська' : 'English' })), language, (v) => o.change({ language: v })),
      volume(t.sounds, VOLUMES, s.effects, (effects) => o.change({ effects })),
      volume(t.music, VOLUMES, s.music, (music) => o.change({ music })),
      choice(t.picture, (['auto', 'full', 'simple', 'plain'] as const).map((value) => ({ value, label: t.pictures[value] })), s.picture, (picture) => o.change({ picture })),
      choice(t.fps, [{ value: true, label: t.on }, { value: false, label: t.off }], s.fps, (fps) => o.change({ fps })),
      p && p.frames > 60 ? h('p.about', null, t.pace(number(p.fps, 0, language), number(p.late * 100, 0, language), number(p.worst, 0, language))) : null,
      h('div.row', null, main(button(t.back, () => o.home(), 'main')), ...more)),
  };
}

export function scout(o: Host, flagsLeft: number): Built {
  const { t, settings: s, cup, mode, language } = o;
  const next = mode === 'cup' && cup ? nextOf(cup) : null;
  const level = mode === 'cup' && cup ? cup.level : s.level;
  const started = next && (next.hill > 0 || next.attempt > 0);
  const sub = mode === 'drill' ? '' : next ? `${t.hillOf(next.hill + 1)}. ${t.attempt(next.attempt + 1)}. ${t.levels[level]}` : `${mode === 'day' ? `${t.day}. ` : ''}${t.levels[level]}`;
  return {
    head: h('header.small', null, h('h2', null, o.title), sub ? h('p.tagline', null, sub, o.best ? h('span.best', null, `. ${t.best(clock(o.best, language))}`) : null) : null),
    sheet: h('section.sheet.scout', null,
      mode === 'drill' ? h('p.task', null, t.drillTexts.plan[0]) : null,
      h('p.mirror', null, t.mirror),
      h('p.left', null, t.flagsLeft(flagsLeft)),
      mode === 'drill' ? null : h('p.about.extra', null, `${t.scouting[o.hint]} ${t.flagsNote}`),
      mode === 'drill' ? null : h('p.about.extra.signs', null, t.signs),
      h('div.row.go', null, button(t.go, () => o.go(), 'main'),
        mode === 'race' ? button(t.newHill, () => o.newHill()) : started ? button(t.newCup, () => o.newCup()) : null,
        button(t.menu, () => o.home()))),
  };
}

export function pause(o: Host): Built {
  const { t, mode } = o;
  return {
    head: null,
    middle: true,
    sheet: h('section.sheet.pause', null, h('h2', null, t.paused), h('p.about', null, t.steering[o.hint]),
      h('div.stack', null, main(button(t.goOn, () => o.goOn(), 'main')),
        mode === 'cup' ? null : button(t.again, () => o.again()),
        mode === 'drill' ? button(t.drillNext, () => o.nextDrill()) : null,
        button(t.leave, () => o.home()))),
  };
}

const line = (o: Host, f: Finish): (HTMLElement | null)[] => {
  const { t, language } = o;
  const said = f.remark ? h('blockquote', null, h('b', null, f.remark.name), h('span', null, f.remark.text)) : null;
  return [
    f.record && f.before ? h('p.record', null, t.record) : f.before && !f.record ? h('p.about', null, t.best(clock(f.before, language))) : null,
    said,
  ];
};

export function result(o: Host): Built {
  const { t, language, mode, cup } = o;
  const f = o.finish!;
  const rows: Row[] = f.rows.map((r, i) => ({ place: i + 1, name: r.name, color: r.color, me: r.me, cells: [clock(r.t, language), t.falls(r.falls)] }));
  const next = cup && nextOf(cup);
  const buttons = mode === 'cup' && cup
    ? [main(button(!next ? t.cupResults : next.attempt ? t.secondTry : t.nextHill, () => o.go(), 'main')), next && !next.attempt ? button(t.cupResults, () => o.openCup()) : null]
    : [main(button(t.again, () => o.again(), 'main')), button(t.newHill, () => o.newHill())];
  return {
    head: h('header.small', null, h('h2', null, o.title)),
    sheet: h('section.sheet.result', null, h('h2', null, t.places[f.place - 1]!), table(rows), ...line(o, f), h('div.row', null, ...buttons, button(t.menu, () => o.home()))),
  };
}

export function cupTable(o: Host, names: readonly { name: string; color: Vec3 }[]): Built {
  const { t, language } = o;
  const cup = o.cup!;
  const all = standings(cup);
  const over = !nextOf(cup);
  const rows: Row[] = all.map((r, i) => ({
    place: i + 1, name: names[r.who]!.name, color: names[r.who]!.color, me: r.who === 0,
    cells: [...r.hills.map((v) => (v === null ? '·' : clock(v, language))), clock(r.sum, language)],
  }));
  const place = all.findIndex((r) => r.who === 0);
  const hills = cup.hills.map((q) => hillName(cup.land, q.seed)[language]).join(', ');
  return {
    head: null,
    middle: true,
    sheet: h('section.sheet.cup', null, h('h2', null, over ? t.cupPlaces[place]! : t.cupResults), h('p.about', null, hills), table(rows, ['', '', '1', '2', '3', t.sum]), h('p.about', null, t.cupCounts),
      h('div.row', null, main(over ? button(t.newCup, () => o.newCup(), 'main') : button(t.nextHill, () => o.go(), 'main')), button(t.menu, () => o.home()))),
  };
}

export function ask(o: Host): Built {
  const { t } = o;
  return {
    head: null,
    middle: true,
    sheet: h('section.sheet.ask', null, h('h2', null, t.drillAsk), h('p', null, t.drillAskNote),
      h('div.row', null, main(button(t.drillYes, () => o.drills(), 'main')), button(t.drillNo, () => o.race()))),
  };
}

export function drillEnd(o: Host, last: boolean): Built {
  const { t } = o;
  const { id, good } = o.drill!;
  const next = last ? button(t.toRace, () => o.nextDrill(), good ? 'main' : '') : button(t.drillNext, () => o.nextDrill(), good ? 'main' : '');
  const again = button(t.again, () => o.again(), good ? '' : 'main');
  main(good ? next : again);
  return {
    head: null,
    middle: true,
    sheet: h('section.sheet.drill', null, h('h2', null, good ? t.drillGood[id.length % t.drillGood.length]! : t.drillBad), h('p', null, good ? (last ? t.drillDone : t.drillNames[id]) : t.drillTips[id]),
      h('div.row', null, ...(good ? [next, again] : [again, next]), button(t.menu, () => o.home()))),
  };
}

export const flagsOf = (level: 0 | 1 | 2, drill: DrillId | null): number => (drill ? 2 : LEVELS[level].flags);
