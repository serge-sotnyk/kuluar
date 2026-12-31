// The page: the picture, the menu over it, input, and what connects them.

import { Hill } from '../core/hill.ts';
import { pilot } from '../core/pilot.ts';
import { BENCH_RULES, type Command } from '../core/ski.ts';
import { HillClient } from '../game/hill-client.ts';
import { Ride } from '../game/ride.ts';
import { loadSettings, saveSettings, type Settings } from '../game/storage.ts';
import { startApp, television } from '../platform/app.ts';
import type { Outfit } from '../view/figure.ts';
import { LOOKS } from '../view/look.ts';
import { Quality, type Pace } from '../view/quality.ts';
import { Stage } from '../view/stage.ts';
import { Controls, keyOf } from './controls.ts';
import { h } from './dom.ts';
import { number, pickLanguage, STRINGS, type Language, type Strings } from './i18n.ts';
import { computeLayout } from './layout.ts';
import { button, choice, navigate } from './widgets.ts';

const ME: Outfit = { jacket: [0.93, 0.27, 0.1], trousers: [0.13, 0.17, 0.3], hat: [0.97, 0.96, 0.94], scarf: [1, 0.77, 0.05], skis: [0.04, 0.5, 0.6], back: [0.16, 0.36, 0.55], head: 'helmet', braids: 0, bag: true };

export class App {
  settings: Settings = loadSettings();
  language: Language = 'uk';
  t: Strings = STRINGS.uk;
  hill: Hill | null = null;
  ride: Ride | null = null;
  /** Faster than life, and a driver instead of a person: only for the checks. */
  rush = 1;
  auto = false;
  ready = false;

  private readonly canvas = h('canvas.scene', { tabindex: -1 });
  private readonly panel = h('div.panel');
  private readonly hud = h('div.hud', { hidden: true });
  private readonly brake = h('button', { type: 'button', tabindex: -1 });
  private readonly jump = h('button', { type: 'button', tabindex: -1 });
  private readonly pads = h('div.pads', { hidden: true }, this.brake, this.jump);
  private readonly count = h('div.count', { hidden: true });
  private readonly notice = h('div.notice', { hidden: true, role: 'alert' });
  private readonly counter = h('div.fps', { hidden: true });
  readonly stage = new Stage(this.canvas, television);
  private readonly quality = new Quality(television, this.stage.renderer.precise);
  private readonly hills = new HillClient();
  private readonly controls: Controls;
  private last = 0;
  private pace: Pace | null = null;
  private result = 0;
  private told = 0;

  constructor(private readonly root: HTMLElement) {
    this.controls = new Controls(this.canvas, { brake: this.brake, hop: this.jump }, () => this.ride !== null);
    root.append(this.canvas, this.hud, this.pads, this.count, this.panel, this.counter, this.notice);
    root.classList.toggle('tv', television);
    root.classList.toggle('touch', matchMedia('(pointer: coarse)').matches);
    window.addEventListener('resize', () => this.resize());
    window.addEventListener('keydown', (e) => {
      if (!e.ctrlKey && !e.metaKey && !e.altKey && this.key(e)) e.preventDefault();
    });
    startApp(() => undefined);
  }

  start(): void {
    this.apply();
    this.stage.setRoles([{ outfit: ME, name: '', color: [0.91, 0.26, 0.12] }], this.t.metre);
    if (!this.stage.renderer.gl) {
      this.say(this.t.noWebgl);
      return;
    }
    this.say(this.t.raising);
    this.hills.ask({ seed: 29 }, ({ hill, scene }) => {
      this.hill = new Hill(hill);
      this.stage.setHill(this.hill, LOOKS.karpaty, scene);
      this.say('');
      this.menu();
      this.ready = true;
    });
    requestAnimationFrame((t) => {
      this.last = t;
      this.loop(t);
    });
  }

  private say(text: string): void {
    this.notice.textContent = text;
    this.notice.hidden = !text;
  }

  private change(patch: Partial<Settings>): void {
    this.settings = { ...this.settings, ...patch };
    saveSettings(this.settings);
    this.apply();
    if (patch.language) this.menu();
  }

  private apply(): void {
    this.language = pickLanguage(this.settings.language);
    this.t = STRINGS[this.language];
    document.documentElement.lang = this.language;
    document.title = this.t.title;
    this.brake.textContent = this.t.brake;
    this.jump.textContent = this.t.jump;
    this.stage.setMetre(this.t.metre);
    this.quality.choose(this.settings.picture);
    this.counter.hidden = !this.settings.fps && new URLSearchParams(location.search).get('fps') !== '1';
    this.resize();
  }

  private resize(): void {
    const l = computeLayout(innerWidth, innerHeight, television);
    this.root.style.setProperty('--text', `${l.text}px`);
    this.root.style.setProperty('--pad', `${l.pad}px`);
    this.root.dataset.kind = l.kind;
    this.stage.renderer.picture = this.quality.now.picture;
    this.stage.resize(innerWidth, innerHeight, this.quality.scale(innerWidth, innerHeight));
  }

  private menu(): void {
    const { t, language } = this;
    this.ride = null;
    this.hud.hidden = this.pads.hidden = this.count.hidden = true;
    const go = button(this.result ? t.again : t.go, () => this.begin(), 'main');
    go.dataset.default = '';
    const p = this.pace;
    this.panel.replaceChildren(
      h('section.sheet', null,
        h('h1', null, t.title),
        h('p', null, this.result ? `${t.time}: ${number(this.result, 1, language)} ${t.seconds}` : t.tagline),
        p && h('p', null, t.pace(number(p.fps, 0, language), number(p.late * 100, 0, language), number(p.worst, 0, language))),
        h('p', null, television ? t.controls.remote : matchMedia('(pointer: coarse)').matches ? t.controls.touch : t.controls.keys),
        go,
        choice(t.picture, (['auto', 'full', 'simple', 'plain'] as const).map((value) => ({ value, label: t.pictures[value] })), this.settings.picture, (picture) => this.change({ picture })),
        choice(t.fps, [{ value: true, label: t.on }, { value: false, label: t.off }], this.settings.fps, (fps) => this.change({ fps })),
        button(language === 'uk' ? 'English' : 'Українська', () => this.change({ language: language === 'uk' ? 'en' : 'uk' })),
      ),
    );
    this.panel.hidden = false;
    go.focus({ preventScroll: true });
  }

  begin(): void {
    if (!this.hill) return;
    this.panel.hidden = true;
    this.ride = new Ride(this.hill, BENCH_RULES, [], null);
    this.stage.clear();
    this.stage.chase.reset(this.ride.b, this.hill);
    this.controls.release();
    this.hud.hidden = this.pads.hidden = this.count.hidden = false;
    this.count.textContent = '3';
    this.canvas.focus({ preventScroll: true });
  }

  private key(e: KeyboardEvent): boolean {
    const k = keyOf(e);
    if (this.ride) {
      if (k === 'KeyR') this.begin();
      else if (k === 'Escape' || k === 'GoBack') this.menu();
      else return this.controls.key(e);
      return true;
    }
    return !e.repeat && navigate(this.panel, k) !== null;
  }

  private command(): Command {
    const { ride, hill } = this;
    return this.auto && ride && hill ? pilot(ride.b, hill, hill.way(hill.plan.routes[0]!), { tuck: true, dare: 0.95 }) : this.controls.command();
  }

  private loop(t: number): void {
    requestAnimationFrame((n) => this.loop(n));
    const ms = t - this.last;
    if (this.quality.rests(ms)) return;
    this.last = t;
    const { renderer } = this.stage;
    if (renderer.lost) {
      this.say(this.t.lostWebgl);
      return;
    }
    if (this.notice.textContent === this.t.lostWebgl) this.say('');
    if (!this.ready) return;
    this.quality.frame(Math.max(ms, 1) / 1000, this.ride !== null);
    const dt = Math.min(Math.max(ms / 1000, 0.001), 0.06);
    if (this.ride) this.race(dt);
    else this.stage.whole({ free: { left: 0, right: 0, top: 0.02, bottom: 0.02 }, flags: [], lines: [], at: 0, sway: 0 }, dt);
    if (!this.counter.hidden && t - this.told > 250) {
      this.told = t;
      const q = this.quality;
      this.counter.textContent = `${q.fps.toFixed(0)} fps  ${q.worst.toFixed(0)} ms  ${(renderer.triangles / 1000).toFixed(0)}k  ${renderer.width}×${renderer.height}  ${renderer.picture}`;
    }
  }

  private race(dt: number): void {
    const ride = this.ride!;
    for (let i = 0; i < this.rush; i++) {
      for (const e of ride.frame(dt, () => this.command())) {
        if (e.type === 'beat') {
          this.count.textContent = e.left ? String(e.left) : '';
          if (!e.left) this.controls.centre();
        } else if (e.type === 'land') {
          this.stage.chase.shake = Math.min(1, e.impact / 14);
          this.stage.burst(ride.me, 18 + e.impact * 2, 2.6);
        } else if (e.type === 'fall') {
          this.stage.chase.shake = 1.2;
          this.stage.burst(ride.me, 90, 5);
        }
      }
    }
    this.stage.ride({ me: ride.me, others: ride.others, signs: [], landing: null, straight: 0, ski: null }, dt);
    this.hud.innerHTML = `<div class="plate"><b>${number(ride.b.t, 1, this.language)}</b> ${this.t.seconds}</div><div class="plate"><b>${number(ride.speed * 3.6, 0, this.language)}</b> ${this.t.kmh}</div>`;
    if (!ride.over) return;
    this.result = ride.b.done;
    const { pace, changed } = this.quality.settle();
    this.pace = pace;
    if (changed) this.resize();
    this.menu();
  }
}
