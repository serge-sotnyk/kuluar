// The page: the picture, the menus over it, input, sound, and the flow from a
// look at the mountain to the finish and back.

import { Sound } from '../audio/sound.ts';
import { hintFor, overAtLip } from '../core/brakes.ts';
import { Hill } from '../core/hill.ts';
import { LANDS } from '../core/lands.ts';
import { LEVELS, rulesOf } from '../core/levels.ts';
import { hillName } from '../core/names.ts';
import { pilot } from '../core/pilot.ts';
import type { Pass } from '../core/plan.ts';
import { company, PLAYER_X, type RivalId, type Rode } from '../core/rivals.ts';
import type { Command, SkiEvent } from '../core/ski.ts';
import { lineOf } from '../core/tape.ts';
import { addressOf, hillOfDay, parseAddress, randomSeed } from '../game/address.ts';
import { CAST, GHOST, ME } from '../game/cast.ts';
import { bestTimes, newCup, nextOf, table as standings, type Cup } from '../game/cup.ts';
import { DRILLS, GATES, SLOW, type DrillId } from '../game/drills.ts';
import { HillClient } from '../game/hill-client.ts';
import type { Place } from '../game/hill-make.ts';
import { remark } from '../game/remarks.ts';
import { Ride } from '../game/ride.ts';
import { bestOf, hillKey, keepBest, loadCup, loadSettings, saveCup, saveSettings, type Best, type Settings } from '../game/storage.ts';
import { startApp, television } from '../platform/app.ts';
import type { Free } from '../view/camera.ts';
import { LOOKS, lookOf } from '../view/look.ts';
import { Quality, type Pace } from '../view/quality.ts';
import { Stage, type Line, type Role, type Sign, type Spot } from '../view/stage.ts';
import { Controls, keyOf } from './controls.ts';
import { h } from './dom.ts';
import { Hud } from './hud.ts';
import { number, pickLanguage, STRINGS, type Language, type Strings } from './i18n.ts';
import { computeLayout, type Kind } from './layout.ts';
import * as screens from './screens.ts';
import { Labels, signOf } from './scout.ts';
import { navigate } from './widgets.ts';

type Mode = 'race' | 'cup' | 'day' | 'drill';
type Screen = 'home' | 'settings' | 'ask' | 'scout' | 'ride' | 'pause' | 'result' | 'cup' | 'drill';
interface Game extends Place { mode: Mode; who: readonly RivalId[]; attempt: number }

/** The race on the lines takes so many seconds, whatever the real time was. */
const LINES = 7;
/** Right after the finish a press still belongs to the ride, ms. */
const DEAF = 650;
/** The sign turns red from this distance on, m. */
const ALARM = 170;
export class App implements screens.Host {
  settings: Settings = loadSettings();
  language: Language = 'uk';
  t: Strings = STRINGS.uk;
  cup: Cup | null = loadCup();
  mode: Mode = 'race';
  title = '';
  best: number | null = null;
  pace: Pace | null = null;
  finish: screens.Finish | null = null;
  drill: { id: DrillId; good: boolean } | null = null;

  hill: Hill | null = null;
  ride: Ride | null = null;
  screen: Screen = 'home';
  /** For the checks: the ride goes so many times faster, and a bot drives. */
  rush = 1;
  auto = false;
  ready = false;

  private readonly canvas = h('canvas.scene', { tabindex: -1 });
  private readonly panel = h('div.panel');
  private readonly corner = h('div');
  private readonly labels = new Labels();
  private readonly hud = new Hud();
  private readonly brake = h('button', { type: 'button', tabindex: -1 });
  private readonly jump = h('button', { type: 'button', tabindex: -1 });
  private readonly pads = h('div.pads', { hidden: true }, this.brake, this.jump);
  private readonly notice = h('div.notice', { hidden: true, role: 'alert' });
  private readonly counter = h('div.fps', { hidden: true });
  readonly stage = new Stage(this.canvas, television);
  readonly sound = new Sound();
  private readonly quality = new Quality(television, this.stage.renderer.precise);
  private readonly hills = new HillClient();
  private readonly controls: Controls;
  private readonly asked = new URLSearchParams(location.search);

  private game: Game;
  /** The mountain that the page has drawn. */
  private drawn = '';
  /** Nobody has skied the mountain behind the first menu yet: the next race is there. */
  private untouched = true;
  private rides: Rode[] | null = null;
  /** The descents of the friends for the next time, on the same mountain. */
  private fresh: Rode[] | null = null;
  private waiting = false;
  private ghost: Best | null = null;
  private readonly flags = new Set<number>();
  private lines: Line[] = [];
  private at = 0;
  private free: Free = { left: 0, right: 0, top: 0.02, bottom: 0.02 };
  private kind: Kind = 'wide';
  private last = 0;
  private lastStill = 0;
  private told = 0;
  private time = 0;
  private placed = false;
  /** The browser is on its way back out of the step "inside". */
  private leaving = false;
  /** The descent has crossed the finish and is in the storage; and it was the best one there. */
  private written = false;
  private record = false;
  /** A mountain has been asked for: the one on the screen, or its signs, are still the old ones. */
  private coming = false;
  private since = -DEAF;
  private inside = false;
  private behind: Screen = 'home';
  /** The exercise that is going on: gates that are passed, and whether everything has gone well. */
  private task = { gate: 0, hits: 0, slow: false, landed: false, clean: false };

  constructor(private readonly root: HTMLElement) {
    this.controls = new Controls(this.canvas, { brake: this.brake, hop: this.jump }, () => this.screen === 'ride');
    root.append(this.canvas, this.labels.root, this.hud.root, this.pads, this.panel, this.corner, this.counter, this.notice);
    root.classList.toggle('tv', television);
    if (!television && matchMedia('(pointer: coarse)').matches) {
      root.classList.add('touch');
      this.controls.kind = 'touch';
    }
    const { seed, land, level } = parseAddress(location.search);
    if (land) this.settings = { ...this.settings, land };
    if (level !== null) this.settings = { ...this.settings, level };
    this.game = this.plain(seed ?? randomSeed(), 'race');
    this.listen();
    startApp(() => {
      if (this.screen === 'settings') this.show('settings');
    });
  }

  private listen(): void {
    window.addEventListener('resize', () => this.resize());
    window.addEventListener('pointerdown', (e) => {
      this.sound.unlock();
      const touch = e.pointerType !== 'mouse';
      if (touch) this.root.classList.add('touch');
      if (this.screen !== 'ride') this.controls.kind = touch ? 'touch' : 'mouse';
    }, true);
    window.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      this.sound.unlock();
      if (this.screen !== 'ride') this.controls.kind = 'keys';
      if (this.key(e)) e.preventDefault();
    });
    window.addEventListener('popstate', () => {
      if (this.leaving) {
        this.leaving = false;
        this.address();
        this.remember();
        return;
      }
      if (!this.inside) return;
      this.inside = false;
      this.escape();
      this.remember();
    });
    const away = (): void => {
      if (this.screen === 'ride' && !this.auto) this.show('pause');
    };
    window.addEventListener('blur', away);
    document.addEventListener('visibilitychange', () => document.hidden && away());
    this.panel.addEventListener('click', (e) => {
      if ((e.target as HTMLElement).closest('button')) this.sound.ui('press');
    });
    // A press on the snow beside a label means the nearest pass.
    this.canvas.addEventListener('click', (e) => {
      const { hill } = this;
      if (this.screen !== 'scout' || !hill || this.coming) return;
      let [near, far]: [Pass | null, number] = [null, 46];
      for (const p of hill.plan.passes) {
        const d = hill.lip(p.x, p.tier) - 6;
        const [x, y] = this.stage.at(p.x, hill.height(p.x, d), d);
        const q = Math.hypot(x - e.clientX, y - e.clientY);
        if (q < far) [near, far] = [p, q];
      }
      if (near) this.toggle(near);
    });
  }

  start(): void {
    this.apply();
    if (!this.stage.renderer.gl) {
      this.say(this.t.noWebgl);
      return;
    }
    const linked = parseAddress(location.search).seed !== null;
    this.show('home');
    this.load(this.game, () => {
      if (linked) this.show('scout');
      this.ready = true;
    });
    requestAnimationFrame((t) => {
      this.last = t;
      this.loop(t);
    });
  }

  // ---- Settings ----

  get hint(): 'keys' | 'mouse' | 'touch' | 'remote' {
    return television ? 'remote' : this.controls.kind;
  }

  private say(text: string): void {
    this.notice.textContent = text;
    this.notice.hidden = !text;
  }

  change(patch: Partial<Settings>): void {
    const was = this.settings;
    this.settings = { ...was, ...patch };
    saveSettings(this.settings);
    this.apply(patch.picture !== undefined);
    if (patch.land || patch.level !== undefined) {
      // The mountain behind the menu becomes one of that land.
      const { settings: s, game: g } = this;
      const same = !patch.land && g.mode === 'race';
      this.untouched = same ? this.untouched : true;
      this.load(this.plain(same ? g.seed : randomSeed(), 'race'), () => undefined);
      if (s.land !== was.land || s.level !== was.level) this.about();
    }
    if (patch.language) {
      this.label();
      this.show(this.screen);
    }
  }

  /** The words under the choices change, and the choice keeps the focus. */
  private about(): void {
    const { t, settings: s } = this;
    this.panel.querySelectorAll('.setup .about').forEach((p, i) => (p.textContent = i ? t.levelNotes[s.level] : t.landNotes[s.land]));
    this.measure();
  }

  /** The key and the button M: everything, no music, nothing. */
  quieter(): void {
    const { effects, music } = this.settings;
    const next = music.on ? [true, false] : effects.on ? [false, false] : [true, true];
    this.change({ effects: { ...effects, on: next[0]! }, music: { ...music, on: next[1]! } });
    if (this.screen === 'home' || this.screen === 'scout') this.dress();
    if (this.screen === 'settings') this.show('settings');
  }

  private apply(picture = true): void {
    const { settings: s } = this;
    this.language = pickLanguage(s.language);
    this.t = STRINGS[this.language];
    document.documentElement.lang = this.language;
    document.title = this.t.title;
    this.brake.textContent = this.t.brake;
    this.jump.textContent = this.t.jump;
    this.stage.setMetre(this.t.metre);
    this.title = hillName(this.game.land, this.game.seed)[this.language];
    this.sound.configure(s.effects, s.music);
    this.roles();
    if (picture) this.quality.choose(s.picture);
    this.counter.hidden = !s.fps && this.asked.get('fps') !== '1';
    this.resize();
  }

  private resize(): void {
    const l = computeLayout(innerWidth, innerHeight, television);
    this.kind = l.kind;
    this.root.style.setProperty('--text', `${l.text}px`);
    this.root.style.setProperty('--pad', `${l.pad}px`);
    this.root.dataset.kind = l.kind;
    this.stage.renderer.picture = this.quality.now.picture;
    this.stage.resize(innerWidth, innerHeight, this.quality.scale(innerWidth, innerHeight));
    this.measure();
  }

  /** The part of the screen that the menu leaves for the mountain. */
  private measure(): void {
    const box = (q: string): DOMRect | null => this.panel.querySelector(q)?.getBoundingClientRect() ?? null;
    const [head, sheet] = [box('header'), box('.sheet')];
    const [W, H] = [innerWidth, innerHeight];
    this.placed = false;
    this.lastStill = 0;
    if (!sheet || this.panel.dataset.middle) this.free = { left: 0, right: 0, top: 0.02, bottom: 0.02 };
    else if (this.kind === 'tall' || (this.kind === 'low' && this.screen === 'home')) this.free = { left: 0.01, right: 0.01, top: (head?.bottom ?? 0) / H + (this.screen === 'scout' ? 0.035 : 0.01), bottom: Math.min(0.75, (H - sheet.top) / H + 0.015) };
    else this.free = { left: Math.min(0.7, Math.max(head?.right ?? 0, sheet.right) / W + 0.01), right: 0.01, top: this.screen === 'scout' ? 0.09 : 0.04, bottom: 0.03 };
  }

  // ---- Mountains ----

  private plain(seed: number, mode: Mode, attempt = 0): Game {
    const { land, level } = this.settings;
    return { mode, seed, land, level, drill: null, who: company(seed), attempt };
  }

  private roles(): void {
    const { game: g, t } = this;
    const all: Role[] = [{ ...ME, name: t.you }, ...g.who.map((id) => ({ ...CAST[id], name: t.rivals[id] })), { ...GHOST, name: t.ghost, ghost: true }];
    this.stage.setRoles(all, t.metre);
  }

  /** Asks for a mountain and its rivals; `then` when the mountain can be seen. */
  private load(g: Game, then: () => void): void {
    this.game = g;
    this.mode = g.mode;
    this.title = hillName(g.land, g.seed)[this.language];
    this.rides = this.fresh = null;
    this.waiting = false;
    this.flags.clear();
    this.lines = [];
    this.roles();
    const key = `${g.land} ${g.seed} ${g.drill ?? ''}`;
    const scene = key !== this.drawn;
    this.coming = true;
    this.labels.root.hidden = true;
    if (scene) this.say(this.t.raising);
    const { seed, land, level, drill, who, attempt } = g;
    this.hills.ask({ seed, land, level, drill, who: drill ? [] : who, attempt, scene }, (reply) => {
      if (reply.type === 'rivals') {
        this.rides = reply.rides;
        if (this.waiting) this.begin();
        return;
      }
      const hill = new Hill(reply.hill);
      this.hill = hill;
      this.coming = false;
      if (reply.scene) {
        this.stage.setHill(hill, drill ? LOOKS[land] : lookOf(land, seed), reply.scene);
        this.drawn = key;
      } else this.stage.hill = hill;
      this.label();
      this.best = drill ? null : (bestOf(hillKey(land, seed, level))?.t ?? null);
      this.placed = false;
      this.say('');
      then();
      if (this.screen === 'scout') this.show('scout');
    });
  }

  private label(): void {
    if (this.hill) this.labels.build(this.hill, this.t, (v) => number(v, 0, this.language), (p) => this.toggle(p));
    this.placed = false;
  }

  private address(): void {
    const { mode, seed, land, level } = this.game;
    const q = new URLSearchParams(mode === 'race' && (this.screen === 'scout' || this.screen === 'result') ? addressOf(seed, land, level) : '');
    for (const k of ['tv', 'fps']) if (this.asked.has(k)) q.set(k, this.asked.get(k)!);
    history.replaceState(history.state, '', `${location.pathname}${q.toString() ? `?${q}` : ''}`);
  }

  // ---- Screens ----

  /** A step in the browser's history stands for "inside", so that Back of a phone goes one step up. */
  private remember(): void {
    if (this.screen === 'home' && this.inside) {
      // Home by a button: the step inside is not needed any more, or Back would have nothing to do once.
      this.inside = false;
      this.leaving = true;
      history.back();
    }
    if (this.screen === 'home' || this.inside || this.leaving) return;
    history.pushState('inside', '');
    this.inside = true;
  }

  show(screen: Screen): void {
    const from = this.screen;
    this.screen = screen;
    this.root.dataset.screen = screen;
    const riding = screen === 'ride' || screen === 'pause';
    this.hud.show(riding);
    this.pads.hidden = screen !== 'ride';
    this.labels.root.hidden = screen !== 'scout' || this.coming;
    if (screen === 'ride') {
      this.panel.replaceChildren();
      this.controls.release();
      this.canvas.focus({ preventScroll: true });
    } else {
      this.build(screen, screen === from);
      this.sound.frame(null);
    }
    this.dress();
    this.remember();
    this.address();
  }

  private build(screen: Exclude<Screen, 'ride'>, again: boolean): void {
    const built = {
      home: () => screens.home(this), settings: () => screens.settings(this), ask: () => screens.ask(this), scout: () => screens.scout(this, this.left), pause: () => screens.pause(this),
      result: () => screens.result(this), cup: () => screens.cupTable(this, this.people()), drill: () => screens.drillEnd(this, this.drill?.id === DRILLS[DRILLS.length - 1]),
    }[screen]();
    // The same menu built anew keeps its focus.
    const items = [...this.panel.querySelectorAll('[data-nav]')];
    const held = again ? items.indexOf(document.activeElement as HTMLElement) : -1;
    if (built.middle) this.panel.dataset.middle = '1';
    else delete this.panel.dataset.middle;
    this.panel.replaceChildren(...(built.head ? [built.head] : []), built.sheet);
    this.measure();
    if (screen === 'scout') {
      this.labels.mark(this.flags);
      if (!again || held < 0) this.labels.first();
      return;
    }
    const next = held >= 0 ? this.panel.querySelectorAll<HTMLElement>('[data-nav]')[held] : null;
    (next ?? this.panel.querySelector<HTMLElement>('[data-default]'))?.focus({ preventScroll: true });
  }

  /** The buttons in the corner. */
  private dress(): void {
    this.corner.replaceChildren(...(this.screen === 'home' ? [screens.corner(this)] : []));
  }

  private people(): { name: string; color: Role['color'] }[] {
    const who = this.cup && this.screen === 'cup' ? this.cup.who : this.game.who;
    return [{ name: this.t.you, color: ME.color }, ...who.map((id) => ({ name: this.t.rivals[id], color: CAST[id].color }))];
  }

  toSettings(): void {
    this.behind = this.screen;
    this.show('settings');
  }

  home(): void {
    if (this.screen === 'settings') {
      this.show(this.behind);
      return;
    }
    this.ride = null;
    this.lines = [];
    this.drill = null;
    if (this.waiting) {
      // Nobody waits for the friends any more.
      this.waiting = false;
      this.say('');
    }
    this.show('home');
    // Not the slope of an exercise and not a mountain of the cup: the one for the next race.
    if (this.game.mode !== 'race') {
      this.untouched = true;
      this.load(this.plain(randomSeed(), 'race'), () => undefined);
    }
  }

  /** Esc and Back. False on the first screen: there it leaves the game. */
  private escape(): boolean {
    const { screen } = this;
    if (screen === 'home') return false;
    this.sound.ui('back');
    if (screen === 'ride') this.show('pause');
    else if (screen === 'pause') this.goOn();
    else this.home();
    return true;
  }

  private key(e: KeyboardEvent): boolean {
    const k = keyOf(e);
    if (k === 'Escape' || k === 'GoBack' || k === 'BrowserBack') return e.repeat || this.escape();
    if (k === 'KeyM') {
      if (!e.repeat) this.quieter();
      return true;
    }
    if (this.screen === 'ride') {
      if (k !== 'KeyR') return this.controls.key(e);
      if (!e.repeat) this.again();
      return true;
    }
    const press = k === 'Enter' || k === 'Space';
    // A key that is held since the ride, or pressed for a jump a moment too late, presses nothing.
    if (press && (e.repeat || performance.now() - this.since < DEAF)) return true;
    if (this.notice.hidden === false && press) return true;
    if (!e.repeat && (k === 'KeyR' || k === 'KeyN') && ['scout', 'result', 'pause'].includes(this.screen)) {
      if (k === 'KeyN' && this.mode === 'race' && this.screen !== 'pause') this.newHill();
      else if (k === 'KeyR' && this.screen === 'scout') this.go();
      else if (k === 'KeyR') this.again();
      return true;
    }
    if (this.screen === 'scout') {
      const go = this.panel.querySelector<HTMLElement>('.go .button')!;
      const on = document.activeElement;
      const row = [...this.panel.querySelectorAll<HTMLElement>('.go .button')];
      if (k.startsWith('Arrow')) {
        const moved = this.labels.arrow(k);
        if (moved) {
          if (moved === 'down' || (moved === 'aside' && this.kind !== 'tall' && k === 'ArrowLeft')) go.focus({ preventScroll: true });
          this.sound.ui('move');
          return true;
        }
        const up = k === 'ArrowUp' && (this.kind === 'tall' || on === go);
        const aside = k === 'ArrowRight' && this.kind !== 'tall' && on === row[row.length - 1];
        if (!row.includes(on as HTMLElement) || up || aside) {
          this.labels.last();
          this.sound.ui('move');
          return true;
        }
      } else if (press && this.labels.root.contains(on)) {
        (on as HTMLElement).click();
        return true;
      }
    }
    const used = navigate(document.activeElement && this.corner.contains(document.activeElement) ? this.root : this.screen === 'home' ? this.root : this.panel, k);
    if (used === 'moved') this.sound.ui('move');
    return used !== null;
  }

  // ---- What the buttons do ----

  /** The button «Race», and «Straight to the mountain» of the first question. */
  race(): void {
    if (!this.settings.met) {
      if (this.screen !== 'ask') {
        this.show('ask');
        return;
      }
      this.met();
    }
    if (this.untouched && this.game.mode === 'race') this.show('scout');
    else this.newHill();
  }

  private met(): void {
    this.settings = { ...this.settings, met: true };
    saveSettings(this.settings);
  }

  newHill(): void {
    this.look(this.plain(randomSeed(), 'race'));
  }

  day(): void {
    const { seed, land } = hillOfDay(new Date());
    this.look({ ...this.plain(seed, 'day'), land });
  }

  openCup(): void {
    this.cup = loadCup() ?? this.cup;
    const { cup } = this;
    const { land, level } = this.settings;
    // A cup in which nobody has ridden yet follows the settings.
    const moved = cup && cup.hills.every((q) => !q.times.length) && (cup.land !== land || cup.level !== level);
    if (!cup || moved || !nextOf(cup)) {
      this.newCup();
      return;
    }
    if (this.screen === 'result') {
      this.show('cup');
      return;
    }
    this.nextInCup();
  }

  newCup(): void {
    this.cup = newCup(randomSeed(), this.settings.land, this.settings.level);
    saveCup(this.cup);
    this.nextInCup();
  }

  private nextInCup(): void {
    const { cup } = this;
    const next = cup && nextOf(cup);
    if (!cup || !next) return;
    this.look({ mode: 'cup', seed: cup.hills[next.hill]!.seed, land: cup.land, level: cup.level, drill: null, who: cup.who, attempt: next.attempt });
  }

  /** To the foot of a mountain. */
  private look(g: Game): void {
    this.ride = null;
    this.drill = null;
    const flags = g.seed === this.game.seed && g.land === this.game.land ? [...this.flags] : [];
    this.load(g, () => undefined);
    for (const f of flags.slice(0, this.most)) this.flags.add(f);
    this.show('scout');
  }

  go(): void {
    if (this.screen === 'result' || this.screen === 'cup') {
      // In the cup: the next descent, or the table when there are no more.
      if (this.cup && nextOf(this.cup)) this.nextInCup();
      else this.show('cup');
      return;
    }
    if (this.coming) return;
    this.begin();
  }

  /** The same mountain once more, at once and with the same flags. In the cup every attempt counts. */
  again(): void {
    if (this.game.mode === 'cup') {
      this.sound.ui('no');
      return;
    }
    this.begin();
  }

  drills(): void {
    this.met();
    this.openDrill(DRILLS[0]!);
  }

  nextDrill(): void {
    const at = this.drill ? DRILLS.indexOf(this.drill.id) : -1;
    const next = DRILLS[at + 1];
    if (next) this.openDrill(next);
    else {
      this.drill = null;
      this.newHill();
    }
  }

  openDrill(id: DrillId): void {
    this.ride = null;
    this.drill = { id, good: false };
    const g: Game = { mode: 'drill', seed: DRILLS.indexOf(id), land: 'karpaty', level: 0, drill: id, who: [], attempt: 0 };
    this.panel.replaceChildren();
    if (id === 'plan') {
      this.load(g, () => undefined);
      this.title = this.t.drillNames.plan;
      this.show('scout');
    } else this.load(g, () => this.begin());
  }

  private get most(): number {
    return screens.flagsOf(this.game.level, this.game.drill);
  }
  private get left(): number {
    return this.most - this.flags.size;
  }

  private toggle(p: Pass): void {
    const { flags } = this;
    if (flags.has(p.i)) flags.delete(p.i);
    else if (this.left > 0) flags.add(p.i);
    else {
      this.sound.ui('no');
      this.tell(this.t.noFlags);
      return;
    }
    this.sound.ui('flag');
    this.labels.mark(flags);
    this.tell(this.t.flagsLeft(this.left));
    this.placed = false;
    this.lastStill = 0;
  }
  private tell(text: string): void {
    const p = this.panel.querySelector('.left');
    if (p) p.textContent = text;
  }

  // ---- The ride ----

  begin(): void {
    const { hill, game: g } = this;
    if (!hill) return;
    if (!g.drill && !this.rides) {
      // On a slow machine the friends are still on their way.
      this.waiting = true;
      this.say(this.t.climbing);
      return;
    }
    if (this.fresh) [this.rides, this.fresh] = [this.fresh, null];
    this.waiting = false;
    this.say('');
    this.untouched = false;
    this.written = this.record = false;
    this.lines = [];
    this.finish = null;
    this.ghost = g.drill ? null : bestOf(hillKey(g.land, g.seed, g.level));
    this.ride = new Ride(hill, rulesOf(g.level, LANDS[g.land]), (this.rides ?? []).map((r) => r.tape), this.ghost?.tape ?? null, PLAYER_X);
    this.task = { gate: 0, hits: 0, slow: false, landed: false, clean: false };
    if (g.drill && g.drill !== 'arcs' && g.drill !== 'plan') hill.plan.passes.forEach((p) => this.flags.add(p.i));
    this.stage.clear();
    this.stage.chase.reset(this.ride.b, hill);
    this.hud.reset(!g.drill, this.t.kmh, this.t.steering[this.hint]);
    this.hud.task(g.drill ? this.t.drillTexts[g.drill][0]! : '');
    this.show('ride');
    this.hud.beat('3', false);
    if (g.drill) this.sound.beat(false);
    else this.sound.start(g.land);
  }

  goOn(): void {
    if (!this.ride) return;
    this.show('ride');
  }

  /** For the checks: what a good driver would press now. */
  advice(): Command {
    const { ride, hill } = this;
    return ride && hill ? pilot(ride.b, hill, hill.way(hill.plan.routes[0]!), { eyes: true, tuck: true, dare: 0.92 }) : { e: 0, brake: false, hop: false };
  }

  private command(): Command {
    return this.auto ? this.advice() : this.controls.command();
  }

  private happened(e: SkiEvent, ride: Ride): void {
    const { t, sound, stage, hud, task } = this;
    const now = performance.now();
    if (e.type === 'hop') sound.hop();
    else if (e.type === 'land') {
      stage.chase.shake = Math.min(1, e.impact / 14);
      stage.burst(ride.me, 18 + e.impact * 2, 2.6);
      sound.land(e.impact / ride.rules.legs, e.clean);
      task.landed = true;
      task.clean ||= e.clean && e.air > 0.6;
      if (e.saved) hud.say(t.saved, 'good', now);
      else if (e.air > 0.6 && e.clean) hud.say(t.clean, 'good', now);
    } else if (e.type === 'fall') {
      stage.chase.shake = 1.2;
      stage.burst(ride.me, 90, 5);
      sound.fall(e.why);
      hud.say({ side: t.turned, hard: t.tooHard, tree: t.trees[this.game.land], stone: t.stone, rock: t.rock }[e.why], 'bad', now);
    } else if (e.type === 'off') {
      sound.off();
      hud.say(t.skiOff, 'bad', now, 2200);
    } else if (e.type === 'on') {
      sound.on();
      hud.say(t.skiOn, 'good', now);
    } else if (e.type === 'tier' && this.rides) {
      const { place } = ride.standing();
      hud.passed(t.bandPlace(place), now);
      sound.band(place);
    } else if (e.type === 'end') sound.finish(this.rides ? this.placeOf(ride.b.done) : task.landed || !ride.b.falls ? 1 : 3);
  }

  private readonly placeOf = (t: number): number => 1 + (this.rides ?? []).filter((r) => r.tape.t < t).length;

  /** What stands on the slope for the person: the signs over the flagged places. */
  private signs(ride: Ride, hill: Hill): Sign[] {
    const { b } = ride;
    const out: Sign[] = [];
    for (const i of this.flags) {
      const p = hill.pass(i);
      const d = hill.lip(p.x, p.tier);
      const far = Math.hypot(d - b.d, p.x - b.x);
      if (p.tier < b.tier || d < b.d - 2) continue;
      out.push({ x: p.x, d, type: p.type, limit: signOf(p), far, alarm: signOf(p) > 0 && far < ALARM && !b.air && !b.down && overAtLip(b, hill, p, signOf(p) / 3.6) > 0.1 });
    }
    if (this.game.drill === 'arcs') {
      const { task } = this;
      for (const g of GATES.slice(task.gate)) out.push({ ...g, type: 'open', limit: 0, far: g.d - b.d, alarm: false });
      if (b.d < SLOW.d) out.push({ x: 0, d: SLOW.d, type: 'cliff', limit: 40, far: SLOW.d - b.d, alarm: task.gate >= GATES.length && ride.speed > SLOW.v * 1.05 && SLOW.d - b.d < 40 });
    }
    return out;
  }

  /** The hints of the easier levels. A wall is told about only where every cliff has a hint. */
  private warning(ride: Ride, hill: Hill): string {
    const hint = this.game.drill ? 'all' : LEVELS[this.game.level].hint;
    if (hint === 'none' || ride.wait > 0) return '';
    const got = hintFor(ride.b, hill, (p) => hint === 'all' || this.flags.has(p.i));
    return got === 'brake' ? this.t.brakeNow : got === 'wall' && hint === 'all' ? this.t.wall : '';
  }

  private exercise(ride: Ride): void {
    const { b } = ride;
    const { task, t, game } = this;
    if (game.drill && game.drill !== 'arcs' && b.t > 0.5 && (b.tier > 0 || (game.drill === 'plan' && b.t > 6))) this.hud.task('');
    if (game.drill !== 'arcs') return;
    const gate = GATES[task.gate];
    if (gate && b.d > gate.d) {
      const hit = Math.abs(b.x - gate.x) < 13;
      task.gate++;
      if (hit) task.hits++;
      this.sound.band(hit ? 1 : 3);
      if (hit) this.hud.say(t.clean, 'good', performance.now(), 800);
      if (task.gate === GATES.length) this.hud.task(t.drillTexts.arcs[1]!);
    }
    if (b.d > SLOW.d - 12 && b.d < SLOW.d + 3 && ride.speed <= SLOW.v * 1.06) task.slow = true;
  }

  private run(dt: number): void {
    const { hill, stage, t, language } = this;
    const ride = this.ride!;
    if (!hill) return;
    for (let i = 0; i < this.rush; i++) {
      for (const e of ride.frame(dt, () => this.command())) {
        if (e.type === 'beat') {
          this.hud.beat(e.left ? String(e.left) : t.start, !e.left);
          this.sound.beat(!e.left);
          // The mouse still lies on the button that was pressed: count from there.
          if (!e.left) this.controls.centre();
        } else this.happened(e, ride);
      }
    }
    this.exercise(ride);
    const { b, me } = ride;
    const { loose } = b;
    stage.ride({
      me, others: ride.others, signs: this.signs(ride, hill), landing: ride.landing(), straight: ride.straight(),
      ski: loose && { x: loose.x, d: loose.d, th: Math.atan2(loose.toX - loose.x, Math.max(1, loose.toD - loose.d)), roll: this.time * 9, stuck: loose.v === 0 },
    }, dt);
    this.sound.frame({ speed: ride.speed, slip: me.slip, edge: Math.abs(me.e), ice: Math.min(1, Math.max(0, hill.iceAt(b.x, b.d))), air: b.air > 0, down: b.down > 0, brake: me.brake });
    const s = ride.standing();
    const rival = this.rides?.[s.rival];
    const gap = rival && b.t > 1.5 ? `${s.gap > 0 ? '▲' : '▼'} ${t.rivals[rival.id]} ${number(Math.abs(s.gap), 1, language)}` : '';
    this.hud.frame(this.rides ? s.place : 0, gap, number(ride.speed * 3.6, 0, language), performance.now());
    this.hud.warn(this.warning(ride, hill));
    if (b.done && !this.written) this.write(ride);
    if (ride.over) this.arrived(ride);
  }

  /** On the finish line, before anything else can happen: the record and the attempt of the cup. */
  private write(ride: Ride): void {
    this.written = true;
    const { game: g, rides } = this;
    if (g.drill || !rides) return;
    const tape = ride.tape();
    this.record = keepBest(hillKey(g.land, g.seed, g.level), tape);
    if (g.mode !== 'cup') return;
    // The cup may have gone on in another tab: only the attempt that it waits for counts.
    this.cup = loadCup() ?? this.cup;
    const next = this.cup && nextOf(this.cup);
    const hill = next && this.cup!.hills[next.hill]!;
    if (!hill || hill.seed !== g.seed || next.attempt !== g.attempt) return;
    hill.times.push([tape.t, ...rides.map((r) => r.tape.t)]);
    saveCup(this.cup);
  }

  private arrived(ride: Ride): void {
    const { game: g, t } = this;
    const { pace, changed } = this.quality.settle();
    this.pace = pace;
    if (changed) this.resize();
    this.since = performance.now();
    this.sound.frame(null);
    const tape = ride.tape();
    if (g.drill) {
      const { task } = this;
      const clean = ride.b.falls === 0;
      const good = g.drill === 'arcs' ? task.hits >= 2 && task.slow : g.drill === 'flight' ? clean && task.clean : clean;
      this.drill = { id: g.drill, good };
      this.ride = null;
      this.show('drill');
      return;
    }
    const rides = this.rides!;
    const before = this.ghost?.t ?? null;
    const { record } = this;
    this.best = Math.min(before ?? Infinity, tape.t);
    const place = this.placeOf(tape.t);
    const rows = [
      { name: t.you, color: ME.color, me: true, t: tape.t, falls: tape.falls.length },
      ...rides.map((r) => ({ name: t.rivals[r.id], color: CAST[r.id].color, me: false, t: r.tape.t, falls: r.tape.falls.length })),
    ].sort((a, b) => a.t - b.t);
    const said = remark({
      place, falls: tape.falls.length, lostSki: this.lostSki(tape.data), near: Math.min(...rides.map((r) => Math.abs(r.tape.t - tape.t))),
      rivals: rides.map((r) => ({ id: r.id, place: 1 + rows.findIndex((q) => q.name === t.rivals[r.id]), falls: r.tape.falls.length })),
    }, Math.random);
    const texts = said && t.remarks[said.id];
    this.finish = { rows, place, before, record, remark: said && texts ? { name: t.rivals[said.who], color: CAST[said.who].color, text: texts[Math.floor(Math.random() * texts.length)]! } : null };
    this.lines = [tape, ...rides.map((r) => r.tape)].map((q, role) => ({ role, points: lineOf(q), falls: q.falls }));
    // The player's line lies on top.
    this.lines.reverse();
    this.at = 0;
    this.ride = null;
    this.show('result');
    if (g.mode !== 'cup') this.others();
  }

  private lostSki(data: Float32Array): boolean {
    for (let i = 13; i < data.length; i += 14) if (data[i]! >= 4) return true;
    return false;
  }

  /** While one looks at the lines, the friends go up again: next time they will make other mistakes. */
  private others(): void {
    const g = { ...this.game, attempt: this.game.attempt + 1 };
    this.game = g;
    const { seed, land, level, drill, who, attempt } = g;
    this.hills.ask({ seed, land, level, drill, who, attempt, scene: false }, (reply) => {
      if (reply.type === 'rivals') this.fresh = reply.rides;
    });
  }

  // ---- Frames ----

  private loop(t: number): void {
    requestAnimationFrame((n) => this.loop(n));
    const ms = t - this.last;
    if (this.quality.rests(ms)) return;
    this.last = t;
    const { renderer } = this.stage;
    if (renderer.lost) {
      this.say(this.t.lostWebgl);
      if (this.screen === 'ride') this.show('pause');
      return;
    }
    if (this.notice.textContent === this.t.lostWebgl) this.say('');
    const riding = this.screen === 'ride' && this.ride !== null;
    this.sound.play(riding || this.screen === 'pause' || this.mode === 'drill' ? null : this.game.land);
    if (!this.hill) return;
    const dt = Math.min(Math.max(ms / 1000, 0.001), 0.06);
    this.time += dt;
    if (riding) {
      this.quality.frame(Math.max(ms, 1) / 1000, this.ride!.wait <= 0);
      this.run(dt);
    } else if (this.screen !== 'pause') this.rest(t, dt);
    if (!this.counter.hidden && t - this.told > 250) {
      this.told = t;
      const q = this.quality;
      this.counter.textContent = `${q.fps.toFixed(0)} fps  ${q.worst.toFixed(0)} ms  ${(renderer.triangles / 1000).toFixed(0)}k  ${renderer.width}×${renderer.height}  ${renderer.picture}`;
    }
  }

  /** The mountain behind the menus. A TV draws it only as often as the flags need to wave. */
  private rest(t: number, dt: number): void {
    const { hill, lines } = this;
    if (!hill) return;
    const end = lines.reduce((m, l) => Math.max(m, l.points[l.points.length - 1]!), 0);
    const runs = this.at < end + 0.5 && lines.length > 0;
    if (runs) this.at += (dt * end) / LINES;
    if (television && !runs && t - this.lastStill < 90) return;
    this.lastStill = t;
    const spots: Spot[] = [...this.flags].map((i) => {
      const p = hill.pass(i);
      return { x: p.x, d: hill.lip(p.x, p.tier) - 6 };
    });
    const sway = this.screen === 'home' && !television ? Math.sin(this.time * 0.12) * 0.7 : 0;
    this.stage.whole({ free: this.free, flags: this.screen === 'home' ? [] : spots, lines, at: this.at, sway }, dt);
    if (this.screen === 'scout' && !this.placed) {
      this.placed = true;
      this.labels.place(this.stage, hill);
    }
  }

  /** For the checks: where everybody stands in the cup. */
  get cupState(): { next: ReturnType<typeof nextOf>; best: (number[] | null)[]; order: number[] } | null {
    return this.cup && { next: nextOf(this.cup), best: this.cup.hills.map((q) => bestTimes(q.times)), order: standings(this.cup).map((r) => r.who) };
  }
}
